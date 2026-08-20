// =============================================================================
// API Server — REST endpoints for the Fennel Fantasy VM ecosystem
// =============================================================================

import type {
  CartridgeId,
  OrganizationId,
  UserId,
  CreateCartridgeRequest,
  UpdateCartridgeRequest,
  PublishResult,
  Cartridge,
  DraftCartridge,
  PublishedCartridge,
  ArchivedCartridge,
  Organization,
  User,
  Member,
  Role,
  Plan,
  AnalyticsSnapshot,
  PlaySession,
  SessionId,
  CompileResult,
  PublishError,
} from '../types/index.ts'
import {
  PLAN_LIMITS,
  hasPermission,
  createCartridgeId,
  createOrganizationId,
  createUserId,
  createSemVer,
  incrementMinor,
  getStandardResolution,
  createDefaultPalette,
  SNES,
} from '../types/index.ts'
import { FennelCompiler } from '../compiler/fennel.ts'
import { estimateCartridgeSize, canPublish } from '../vm/runtime.ts'

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// In-Memory Store (replace with real DB in production)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

class Store {
  private cartridges = new Map<CartridgeId, Cartridge>()
  private organizations = new Map<OrganizationId, Organization>()
  private users = new Map<UserId, User>()
  private members = new Map<string, Member>()  // key: `${orgId}:${userId}`
  private sessions = new Map<SessionId, PlaySession>()
  private analytics = new Map<CartridgeId, AnalyticsSnapshot>()

  // Cartridge operations
  public getCartridge(id: CartridgeId): Cartridge | undefined {
    return this.cartridges.get(id)
  }

  public saveCartridge(cartridge: Cartridge): void {
    this.cartridges.set(cartridge.id, cartridge)
  }

  public deleteCartridge(id: CartridgeId): boolean {
    return this.cartridges.delete(id)
  }

  public listCartridgesByOrg(orgId: OrganizationId): Cartridge[] {
    return [...this.cartridges.values()].filter(c => c.organizationId === orgId)
  }

  public countCartridgesByOrg(orgId: OrganizationId): number {
    return this.listCartridgesByOrg(orgId).length
  }

  // Organization operations
  public getOrganization(id: OrganizationId): Organization | undefined {
    return this.organizations.get(id)
  }

  public saveOrganization(org: Organization): void {
    this.organizations.set(org.id, org)
  }

  // User operations
  public getUser(id: UserId): User | undefined {
    return this.users.get(id)
  }

  public saveUser(user: User): void {
    this.users.set(user.id, user)
  }

  // Member operations
  public getMember(orgId: OrganizationId, userId: UserId): Member | undefined {
    return this.members.get(`${orgId}:${userId}`)
  }

  public saveMember(member: Member): void {
    this.members.set(`${member.organizationId}:${member.userId}`, member)
  }

  // Analytics
  public getAnalytics(cartridgeId: CartridgeId): AnalyticsSnapshot | undefined {
    return this.analytics.get(cartridgeId)
  }

  public saveAnalytics(cartridgeId: CartridgeId, snapshot: AnalyticsSnapshot): void {
    this.analytics.set(cartridgeId, snapshot)
  }

  // Sessions
  public saveSession(session: PlaySession): void {
    this.sessions.set(session.id, session)
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// API Service — Business logic
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export class FennelVMAPI {
  private readonly store = new Store()
  private readonly compiler = new FennelCompiler()

  // ──────────────────────────────────────────────────────────────────────────
  // Cartridge CRUD
  // ──────────────────────────────────────────────────────────────────────────

  public createCartridge(
    userId: UserId,
    orgId: OrganizationId,
    request: CreateCartridgeRequest
  ): { ok: true; cartridge: DraftCartridge } | { ok: false; error: string } {
    // Check permissions
    const member = this.store.getMember(orgId, userId)
    if (!member || !hasPermission(member.role, 'cartridge:create')) {
      return { ok: false, error: 'FORBIDDEN' }
    }

    // Check org limits
    const org = this.store.getOrganization(orgId)
    if (!org) return { ok: false, error: 'ORGANIZATION_NOT_FOUND' }

    const limits = PLAN_LIMITS[org.plan]
    const currentCount = this.store.countCartridgesByOrg(orgId)
    if (currentCount >= limits.maxCartridges) {
      return { ok: false, error: 'ORGANIZATION_CART_LIMIT' }
    }

    // Create draft
    const id = createCartridgeId(`c_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`)
    const now = new Date()
    const draft: DraftCartridge = {
      __tag: 'Draft',
      id,
      organizationId: orgId,
      revision: 1,
      title: request.title,
      description: '',
      resolution: request.resolution,
      palette: createDefaultPalette(),
      sprites: [],
      samples: [],
      map: null,
      fennelCode: this.getDefaultFennelTemplate(),
      luaBytecode: null,
      visibility: request.visibility,
      sourceVisibility: 'open',
      createdAt: now,
      updatedAt: now,
    }

    this.store.saveCartridge(draft)
    return { ok: true, cartridge: draft }
  }

  public updateCartridge(
    userId: UserId,
    cartridgeId: CartridgeId,
    updates: UpdateCartridgeRequest
  ): { ok: true; cartridge: DraftCartridge } | { ok: false; error: string } {
    const cartridge = this.store.getCartridge(cartridgeId)
    if (!cartridge) return { ok: false, error: 'NOT_FOUND' }

    // Only drafts can be edited
    if (cartridge.__tag !== 'Draft') {
      return { ok: false, error: 'IMMUTABLE' }
    }

    // Check permissions
    const member = this.store.getMember(cartridge.organizationId, userId)
    if (!member || !hasPermission(member.role, 'cartridge:update')) {
      return { ok: false, error: 'FORBIDDEN' }
    }

    // Apply updates
    const updated: DraftCartridge = {
      ...cartridge,
      ...(updates.title !== undefined && { title: updates.title }),
      ...(updates.description !== undefined && { description: updates.description }),
      ...(updates.resolution !== undefined && { resolution: updates.resolution }),
      ...(updates.palette !== undefined && { palette: updates.palette }),
      ...(updates.sprites !== undefined && { sprites: updates.sprites }),
      ...(updates.samples !== undefined && { samples: updates.samples }),
      ...(updates.map !== undefined && { map: updates.map }),
      ...(updates.fennelCode !== undefined && { fennelCode: updates.fennelCode }),
      ...(updates.visibility !== undefined && { visibility: updates.visibility }),
      ...(updates.sourceVisibility !== undefined && { sourceVisibility: updates.sourceVisibility }),
      updatedAt: new Date(),
    }

    this.store.saveCartridge(updated)
    return { ok: true, cartridge: updated }
  }

  public compileCartridge(
    userId: UserId,
    cartridgeId: CartridgeId
  ): { ok: true; cartridge: DraftCartridge } | { ok: false; error: string } {
    const cartridge = this.store.getCartridge(cartridgeId)
    if (!cartridge) return { ok: false, error: 'NOT_FOUND' }
    if (cartridge.__tag !== 'Draft') return { ok: false, error: 'IMMUTABLE' }

    const member = this.store.getMember(cartridge.organizationId, userId)
    if (!member || !hasPermission(member.role, 'cartridge:update')) {
      return { ok: false, error: 'FORBIDDEN' }
    }

    const result = this.compiler.compile(cartridge.fennelCode)
    if (!result.ok) {
      return { ok: false, error: `COMPILE_ERROR: ${result.error} (line ${result.line})` }
    }

    const updated: DraftCartridge = {
      ...cartridge,
      luaBytecode: result.luaBytecode,
      updatedAt: new Date(),
    }

    this.store.saveCartridge(updated)
    return { ok: true, cartridge: updated }
  }

  public publishCartridge(
    userId: UserId,
    cartridgeId: CartridgeId
  ): PublishResult {
    const cartridge = this.store.getCartridge(cartridgeId)
    if (!cartridge) return { ok: false, error: 'NO_CHANGES' }

    if (cartridge.__tag !== 'Draft') {
      return { ok: false, error: 'NO_CHANGES' }
    }

    // Check permissions
    const member = this.store.getMember(cartridge.organizationId, userId)
    if (!member || !hasPermission(member.role, 'cartridge:publish')) {
      return { ok: false, error: 'NO_CHANGES' }
    }

    // Compile if not already compiled
    let luaBytecode = cartridge.luaBytecode
    if (!luaBytecode) {
      const compileResult = this.compiler.compile(cartridge.fennelCode)
      if (!compileResult.ok) {
        return { ok: false, error: 'COMPILATION_ERROR' }
      }
      luaBytecode = compileResult.luaBytecode
    }

    // Validate publish constraints
    const validation = canPublish(cartridge)
    if (!validation.ok) {
      if (validation.reason?.includes('too large')) return { ok: false, error: 'CART_TOO_LARGE' }
      if (validation.reason?.includes('Palette')) return { ok: false, error: 'PALETTE_OVERFLOW' }
      if (validation.reason?.includes('sprites')) return { ok: false, error: 'TOO_MANY_SPRITES' }
      return { ok: false, error: 'CART_TOO_LARGE' }
    }

    if (cartridge.fennelCode.trim().length === 0) {
      return { ok: false, error: 'EMPTY_CODE' }
    }

    // Determine version
    const existingPublished = [...this.store.listCartridgesByOrg(cartridge.organizationId)]
      .filter((c): c is PublishedCartridge => c.__tag === 'Published' && c.title === cartridge.title)
      .sort((a, b) => b.revision - a.revision)[0]

    const version = existingPublished
      ? incrementMinor(existingPublished.version)
      : createSemVer(0, 1, 0)!

    // Create published cartridge
    const published: PublishedCartridge = {
      __tag: 'Published',
      id: cartridge.id,
      organizationId: cartridge.organizationId,
      revision: existingPublished ? existingPublished.revision + 1 : 1,
      version,
      title: cartridge.title,
      description: cartridge.description,
      resolution: cartridge.resolution,
      palette: cartridge.palette,
      sprites: cartridge.sprites,
      samples: cartridge.samples,
      map: cartridge.map,
      fennelCode: cartridge.sourceVisibility === 'open' ? cartridge.fennelCode : '',
      luaBytecode,
      visibility: cartridge.visibility,
      sourceVisibility: cartridge.sourceVisibility,
      publishedAt: new Date(),
      parentRevision: existingPublished?.revision ?? null,
      sizeBytes: estimateCartridgeSize({ ...cartridge, luaBytecode }),
    }

    this.store.saveCartridge(published)

    // Archive previous version if exists
    if (existingPublished) {
      const archived: ArchivedCartridge = {
        __tag: 'Archived',
        id: existingPublished.id,
        organizationId: existingPublished.organizationId,
        revision: existingPublished.revision,
        version: existingPublished.version,
        title: existingPublished.title,
        publishedAt: existingPublished.publishedAt,
        archivedAt: new Date(),
        analyticsSnapshot: this.store.getAnalytics(existingPublished.id) ?? {
          impressions: 0, plays: 0, completions: 0, avgDurationMs: 0,
          conversions: 0, bounceRate: 0, engagementCurve: [], capturedAt: new Date(),
        },
      }
      this.store.saveCartridge(archived)
    }

    return { ok: true, cartridge: published }
  }

  public unpublishCartridge(
    userId: UserId,
    cartridgeId: CartridgeId
  ): { ok: true; cartridge: DraftCartridge } | { ok: false; error: string } {
    const cartridge = this.store.getCartridge(cartridgeId)
    if (!cartridge) return { ok: false, error: 'NOT_FOUND' }
    if (cartridge.__tag !== 'Published') return { ok: false, error: 'NOT_PUBLISHED' }

    const member = this.store.getMember(cartridge.organizationId, userId)
    if (!member || !hasPermission(member.role, 'cartridge:unpublish')) {
      return { ok: false, error: 'FORBIDDEN' }
    }

    // Convert back to draft
    const draft: DraftCartridge = {
      __tag: 'Draft',
      id: cartridge.id,
      organizationId: cartridge.organizationId,
      revision: cartridge.revision,
      title: cartridge.title,
      description: cartridge.description,
      resolution: cartridge.resolution,
      palette: cartridge.palette,
      sprites: cartridge.sprites,
      samples: cartridge.samples,
      map: cartridge.map,
      fennelCode: cartridge.fennelCode,
      luaBytecode: cartridge.luaBytecode,
      visibility: cartridge.visibility,
      sourceVisibility: cartridge.sourceVisibility,
      createdAt: cartridge.publishedAt,
      updatedAt: new Date(),
    }

    this.store.saveCartridge(draft)
    return { ok: true, cartridge: draft }
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Analytics
  // ──────────────────────────────────────────────────────────────────────────

  public recordPlay(cartridgeId: CartridgeId, session: PlaySession): void {
    this.store.saveSession(session)
  }

  public getAnalytics(
    userId: UserId,
    cartridgeId: CartridgeId
  ): AnalyticsSnapshot | null {
    const cartridge = this.store.getCartridge(cartridgeId)
    if (!cartridge) return null

    const member = this.store.getMember(cartridge.organizationId, userId)
    if (!member || !hasPermission(member.role, 'analytics:read')) {
      return null
    }

    return this.store.getAnalytics(cartridgeId) ?? null
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Helpers
  // ──────────────────────────────────────────────────────────────────────────

  private getDefaultFennelTemplate(): string
  {
    return `;; Fennel Fantasy VM — SNES Cartridge
;; Resolution: 256x224 | Colors: 256 | Audio: 8 channels

(fn _init []
  ;; Called once when cartridge loads
  (print "Hello, SNES!" 10 10 7))

(fn _update []
  ;; Called every frame (~60fps)
  (snes.cls 0))

(fn _draw []
  ;; Called after _update
  (snes.print "FENNEL VM" 96 104 7)
  (snes.circfill 128 112 32 12))

;; Register callbacks
(set _G._init _init)
(set _G._update _update)
(set _G._draw _draw)
`
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// HTTP Server (Bun/Deno compatible)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export function createServer(api: FennelVMAPI): { port: number; start: () => void } {
  const PORT = parseInt(process.env.PORT ?? '3000')

  return {
    port: PORT,
    start() {
      Bun.serve({
        port: PORT,
        async fetch(req) {
          const url = new URL(req.url)

          // CARTridges endpoints
          if (url.pathname === '/api/cartridges' && req.method === 'POST') {
            const body = await req.json() as CreateCartridgeRequest
            const userId = req.headers.get('x-user-id') as UserId
            const orgId = req.headers.get('x-org-id') as OrganizationId
            const result = api.createCartridge(userId, orgId, body)
            return Response.json(result, { status: result.ok ? 201 : 400 })
          }

          if (url.pathname.startsWith('/api/cartridges/') && req.method === 'PUT') {
            const id = url.pathname.split('/')[3] as CartridgeId
            const body = await req.json() as UpdateCartridgeRequest
            const userId = req.headers.get('x-user-id') as UserId
            const result = api.updateCartridge(userId, id, body)
            return Response.json(result, { status: result.ok ? 200 : 400 })
          }

          if (url.pathname.startsWith('/api/cartridges/') && req.url.endsWith('/publish') && req.method === 'POST') {
            const id = url.pathname.split('/')[3] as CartridgeId
            const userId = req.headers.get('x-user-id') as UserId
            const result = api.publishCartridge(userId, id)
            return Response.json(result, { status: result.ok ? 200 : 400 })
          }

          if (url.pathname.startsWith('/api/cartridges/') && req.url.endsWith('/compile') && req.method === 'POST') {
            const id = url.pathname.split('/')[3] as CartridgeId
            const userId = req.headers.get('x-user-id') as UserId
            const result = api.compileCartridge(userId, id)
            return Response.json(result, { status: result.ok ? 200 : 400 })
          }

          // Health check
          if (url.pathname === '/health') {
            return Response.json({ status: 'ok', vm: 'fennel-snes', version: '0.1.0' })
          }

          return Response.json({ error: 'Not found' }, { status: 404 })
        },
      })

      console.log(`🎮 Fennel Fantasy VM API running on http://localhost:${PORT}`)
    },
  }
}
