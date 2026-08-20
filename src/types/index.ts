// =============================================================================
// SNES Fantasy VM — Core Types
// Every invariant encoded as a type. Illegal states are unrepresentable.
// =============================================================================

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Branded Types — Prevent ID mixing at compile time
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

declare const CartridgeIdBrand: unique symbol
export type CartridgeId = string & { readonly [CartridgeIdBrand]: typeof CartridgeIdBrand }

declare const OrganizationIdBrand: unique symbol
export type OrganizationId = string & { readonly [OrganizationIdBrand]: typeof OrganizationIdBrand }

declare const UserIdBrand: unique symbol
export type UserId = string & { readonly [UserIdBrand]: typeof UserIdBrand }

declare const SessionIdBrand: unique symbol
export type SessionId = string & { readonly [SessionIdBrand]: typeof SessionIdBrand }

// Branded constructors (runtime)
export function createCartridgeId(id: string): CartridgeId {
  if (!/^c_[a-z0-9]{8,}$/.test(id)) throw new Error(`Invalid CartridgeId: ${id}`)
  return id as CartridgeId
}

export function createOrganizationId(id: string): OrganizationId {
  if (!/^org_[a-z0-9]{8,}$/.test(id)) throw new Error(`Invalid OrganizationId: ${id}`)
  return id as OrganizationId
}

export function createUserId(id: string): UserId {
  if (!/^u_[a-z0-9]{8,}$/.test(id)) throw new Error(`Invalid UserId: ${id}`)
  return id as UserId
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// SNES Constants — The hardware spec
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const SNES = {
  // Display
  BASE_WIDTH: 256,
  BASE_HEIGHT: 224,
  HIRES_WIDTH: 512,
  HIRES_HEIGHT: 448,
  OVERSCAN_WIDTH: 256,
  OVERSCAN_HEIGHT: 240,
  MAX_PALETTE_COLORS: 256,
  MAX_COLORS_PER_TILE: 16,        // 4-bit color depth per tile
  MAX_TILE_SIZE: 16,               // 16x16 pixels

  // Sprites
  MAX_SPRITES: 128,                // total OAM entries
  MAX_SPRITES_PER_SCANLINE: 32,    // hardware limit per scanline
  MIN_SPRITE_SIZE: 8,              // 8x8
  MAX_SPRITE_SIZE: 16,             // 16x16

  // Audio
  MAX_AUDIO_CHANNELS: 8,
  MAX_SAMPLE_RATE: 32000,
  SUPPORTED_SAMPLE_RATES: [8000, 11025, 16000, 22050, 32000] as const,
  SAMPLE_BITS: 16,

  // Memory
  MAX_MAIN_RAM_BYTES: 131072,      // 128 KB
  MAX_VRAM_BYTES: 65536,           // 64 KB
  MAX_AVARAM_BYTES: 65536,         // 64 KB audio RAM

  // Cart
  MAX_CART_SIZE_BYTES: 2_000_000,  // 2MB web limit (real SNES: 6MB)
  MAX_MAP_WIDTH: 1024,
  MAX_MAP_HEIGHT: 1024,

  // Code
  MAX_FENNEL_SOURCE_BYTES: 65536,  // 64KB source limit
} as const

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Resolution — Only valid SNES modes (discriminated union)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type Resolution =
  | { readonly width: 256; readonly height: 224; readonly mode: 'standard' }
  | { readonly width: 512; readonly height: 448; readonly mode: 'hires' }
  | { readonly width: 256; readonly height: 240; readonly mode: 'overscan' }

const VALID_RESOLUTIONS: readonly Resolution[] = [
  { width: 256, height: 224, mode: 'standard' },
  { width: 512, height: 448, mode: 'hires' },
  { width: 256, height: 240, mode: 'overscan' },
]

export function createResolution(width: number, height: number): Resolution | null {
  const found = VALID_RESOLUTIONS.find(r => r.width === width && r.height === height)
  return found ?? null
}

export function getStandardResolution(): Resolution {
  return { width: 256, height: 224, mode: 'standard' }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Color — 15-bit BGR (SNES native format)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

declare const PaletteColorBrand: unique symbol
export type PaletteColor = number & { readonly [PaletteColorBrand]: typeof PaletteColorBrand }

/**
 * Create a PaletteColor from individual BGR components.
 * Each channel is 5 bits (0-31).
 * SNES stores color as: 0bbbbbgg gggrrrrr (15 bits, MSB unused)
 */
export function createPaletteColor(blue: number, green: number, red: number): PaletteColor | null {
  if (blue < 0 || blue > 31 || green < 0 || green > 31 || red < 0 || red > 31) return null
  const value = ((blue & 0x1F) << 10) | ((green & 0x1F) << 5) | (red & 0x1F)
  return value as PaletteColor
}

/**
 * Create a PaletteColor from hex (e.g., 0xFF0000 = red).
 * Auto-converts 24-bit RGB to 15-bit BGR.
 */
export function createPaletteColorFromHex(hex: number): PaletteColor | null {
  if (hex < 0 || hex > 0xFFFFFF) return null
  const r8 = (hex >> 16) & 0xFF
  const g8 = (hex >> 8) & 0xFF
  const b8 = hex & 0xFF
  // Convert 8-bit to 5-bit (round to nearest)
  const r5 = Math.round((r8 / 255) * 31)
  const g5 = Math.round((g8 / 255) * 31)
  const b5 = Math.round((b8 / 255) * 31)
  return createPaletteColor(b5, g5, r5)
}

export function paletteColorToHex(color: PaletteColor): string {
  const r5 = color & 0x1F
  const g5 = (color >> 5) & 0x1F
  const b5 = (color >> 10) & 0x1F
  const r8 = Math.round((r5 / 31) * 255)
  const g8 = Math.round((g5 / 31) * 255)
  const b8 = Math.round((b5 / 31) * 255)
  return `#${r8.toString(16).padStart(2, '0')}${g8.toString(16).padStart(2, '0')}${b8.toString(16).padStart(2, '0')}`
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Palette — Max 256 colors (SNES limit)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type Palette = {
  readonly colors: readonly PaletteColor[]  // length 1..256
}

export function createPalette(colors: readonly PaletteColor[]): Palette | null {
  if (colors.length === 0) return null
  if (colors.length > SNES.MAX_PALETTE_COLORS) return null
  return { colors }
}

export function createDefaultPalette(): Palette {
  // SNES-ish default palette: greyscale + some primary colors
  const colors: PaletteColor[] = []
  // Greyscale (16 shades)
  for (let i = 0; i < 16; i++) {
    const v = Math.round((i / 15) * 31)
    colors.push(createPaletteColor(v, v, v)!)
  }
  // Fill rest with black
  while (colors.length < 256) {
    colors.push(createPaletteColor(0, 0, 0)!)
  }
  return { colors }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Sprite — 4-bit indexed, 8x8 or 16x16
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type SpriteSize = 8 | 16
export type SpriteIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15

export type Sprite = {
  readonly width: SpriteSize
  readonly height: SpriteSize
  readonly pixels: readonly SpriteIndex[]  // length = width*height
}

export function createSprite(width: SpriteSize, height: SpriteSize, pixels: readonly SpriteIndex[]): Sprite | null {
  if (pixels.length !== width * height) return null
  // Validate all pixels are valid 4-bit indices
  if (!pixels.every(p => p >= 0 && p <= 15)) return null
  return { width, height, pixels }
}

export function createEmptySprite(size: SpriteSize): Sprite {
  return { width: size, height: size, pixels: new Array(size * size).fill(0) as SpriteIndex[] }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Sample — 16-bit PCM audio
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type SampleRate = 8000 | 11025 | 16000 | 22050 | 32000

export type Sample = {
  readonly samples: readonly number[]  // 16-bit signed PCM (-32768..32767)
  readonly sampleRate: SampleRate
}

export function createSample(samples: readonly number[], sampleRate: number): Sample | null {
  if (!SNES.SUPPORTED_SAMPLE_RATES.includes(sampleRate as SampleRate)) return null
  if (samples.some(s => s < -32768 || s > 32767)) return null
  return { samples, sampleRate: sampleRate as SampleRate }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TileMap — Background tile layer
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type TileMap = {
  readonly width: number   // ≤ 1024
  readonly height: number  // ≤ 1024
  readonly tiles: readonly number[]  // tile indices (length = width*height)
}

export function createTileMap(width: number, height: number, tiles: readonly number[]): TileMap | null {
  if (width <= 0 || width > SNES.MAX_MAP_WIDTH) return null
  if (height <= 0 || height > SNES.MAX_MAP_HEIGHT) return null
  if (tiles.length !== width * height) return null
  return { width, height, tiles }
}

export function createEmptyTileMap(width: number, height: number): TileMap | null {
  return createTileMap(width, height, new Array(width * height).fill(0))
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// SemVer — Cartridge versioning
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type SemVer = {
  readonly major: number
  readonly minor: number
  readonly patch: number
}

export function createSemVer(major: number, minor: number, patch: number): SemVer | null {
  if (major < 0 || minor < 0 || patch < 0) return null
  if (!Number.isInteger(major) || !Number.isInteger(minor) || !Number.isInteger(patch)) return null
  return { major, minor, patch }
}

export function incrementMinor(v: SemVer): SemVer {
  return { major: v.major, minor: v.minor + 1, patch: 0 }
}

export function incrementPatch(v: SemVer): SemVer {
  return { major: v.major, minor: v.minor, patch: v.patch + 1 }
}

export function semVerToString(v: SemVer): string {
  return `${v.major}.${v.minor}.${v.patch}`
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Organization Plans — Limits encoded in types
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type Plan = 'free' | 'pro' | 'enterprise'

export type PlanLimits = {
  readonly maxCartridges: number
  readonly maxStorageBytes: number
  readonly canHideSource: boolean
  readonly maxCollaborators: number
  readonly customDomain: boolean
  readonly analyticsRetentionDays: number
}

export const PLAN_LIMITS: Record<Plan, PlanLimits> = {
  free: {
    maxCartridges: 3,
    maxStorageBytes: 10_485_760,  // 10MB
    canHideSource: false,
    maxCollaborators: 1,
    customDomain: false,
    analyticsRetentionDays: 7,
  },
  pro: {
    maxCartridges: 50,
    maxStorageBytes: 104_857_600,  // 100MB
    canHideSource: true,
    maxCollaborators: 10,
    customDomain: true,
    analyticsRetentionDays: 90,
  },
  enterprise: {
    maxCartridges: Infinity,
    maxStorageBytes: 1_073_741_824,  // 1GB
    canHideSource: true,
    maxCollaborators: Infinity,
    customDomain: true,
    analyticsRetentionDays: 365,
  },
} as const

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Roles — Access control within an organization
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type Role = 'owner' | 'admin' | 'editor' | 'viewer'

export type Permission =
  | 'cartridge:create'
  | 'cartridge:read'
  | 'cartridge:update'
  | 'cartridge:delete'
  | 'cartridge:publish'
  | 'cartridge:unpublish'
  | 'analytics:read'
  | 'analytics:export'
  | 'members:invite'
  | 'members:remove'
  | 'organization:manage'
  | 'billing:manage'

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner: [
    'cartridge:create', 'cartridge:read', 'cartridge:update', 'cartridge:delete',
    'cartridge:publish', 'cartridge:unpublish',
    'analytics:read', 'analytics:export',
    'members:invite', 'members:remove',
    'organization:manage', 'billing:manage',
  ],
  admin: [
    'cartridge:create', 'cartridge:read', 'cartridge:update', 'cartridge:delete',
    'cartridge:publish', 'cartridge:unpublish',
    'analytics:read', 'analytics:export',
    'members:invite', 'members:remove',
    'organization:manage',
  ],
  editor: [
    'cartridge:create', 'cartridge:read', 'cartridge:update',
    'cartridge:publish',
    'analytics:read',
  ],
  viewer: [
    'cartridge:read',
    'analytics:read',
  ],
} as const

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission)
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Domain Entities
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type Member = {
  readonly userId: UserId
  readonly organizationId: OrganizationId
  readonly role: Role
  readonly joinedAt: Date
}

export type Organization = {
  readonly id: OrganizationId
  readonly name: string
  readonly plan: Plan
  readonly ownerId: UserId
  readonly memberCount: number
  readonly storageUsedBytes: number
  readonly createdAt: Date
}

export type User = {
  readonly id: UserId
  readonly email: string
  readonly displayName: string
  readonly createdAt: Date
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Cartridge — The core entity
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type CartridgeVisibility = 'public' | 'unlisted' | 'private'

export type SourceVisibility = 'open' | 'compiled-only'

/**
 * DraftCartridge — Mutable, editable, not yet live.
 * All fields except id/organizationId/revision are mutable.
 */
export type DraftCartridge = {
  readonly __tag: 'Draft'
  readonly id: CartridgeId
  readonly organizationId: OrganizationId
  readonly revision: number
  title: string
  description: string
  resolution: Resolution
  palette: Palette
  sprites: readonly Sprite[]
  samples: readonly Sample[]
  map: TileMap | null
  fennelCode: string
  luaBytecode: string | null   // null until compiled
  visibility: CartridgeVisibility
  sourceVisibility: SourceVisibility
  readonly createdAt: Date
  updatedAt: Date
}

/**
 * PublishedCartridge — IMMUTABLE. Once published, never changes.
 * To modify: create a new DraftCartridge from this one.
 */
export type PublishedCartridge = {
  readonly __tag: 'Published'
  readonly id: CartridgeId
  readonly organizationId: OrganizationId
  readonly revision: number
  readonly version: SemVer
  readonly title: string
  readonly description: string
  readonly resolution: Resolution
  readonly palette: Palette
  readonly sprites: readonly Sprite[]
  readonly samples: readonly Sample[]
  readonly map: TileMap | null
  readonly fennelCode: string           // only present if sourceVisibility='open'
  readonly luaBytecode: string          // always present
  readonly visibility: CartridgeVisibility
  readonly sourceVisibility: SourceVisibility
  readonly publishedAt: Date
  readonly parentRevision: number | null
  readonly sizeBytes: number            // total serialized size
}

/**
 * ArchivedCartridge — Was published, now retired.
 * Immutable. Analytics retained per plan limits.
 */
export type ArchivedCartridge = {
  readonly __tag: 'Archived'
  readonly id: CartridgeId
  readonly organizationId: OrganizationId
  readonly revision: number
  readonly version: SemVer
  readonly title: string
  readonly publishedAt: Date
  readonly archivedAt: Date
  readonly analyticsSnapshot: AnalyticsSnapshot
}

export type Cartridge = DraftCartridge | PublishedCartridge | ArchivedCartridge

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Analytics
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type AnalyticsSnapshot = {
  readonly impressions: number
  readonly plays: number
  readonly completions: number
  readonly avgDurationMs: number
  readonly conversions: number
  readonly bounceRate: number          // % who left within 5 seconds
  readonly engagementCurve: readonly number[]  // play duration histogram buckets
  readonly capturedAt: Date
}

export type PlaySession = {
  readonly id: SessionId
  readonly cartridgeId: CartridgeId
  readonly startedAt: Date
  readonly endedAt: Date | null
  readonly durationMs: number
  readonly completed: boolean
  readonly converted: boolean
  readonly referer: string | null
  readonly userAgent: string | null
  readonly country: string | null
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// API Types — Request/Response
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type CreateCartridgeRequest = {
  readonly title: string
  readonly resolution: Resolution
  readonly visibility: CartridgeVisibility
}

export type UpdateCartridgeRequest = {
  readonly title?: string
  readonly description?: string
  readonly resolution?: Resolution
  readonly palette?: Palette
  readonly sprites?: readonly Sprite[]
  readonly samples?: readonly Sample[]
  readonly map?: TileMap | null
  readonly fennelCode?: string
  readonly visibility?: CartridgeVisibility
  readonly sourceVisibility?: SourceVisibility
}

export type PublishResult =
  | { readonly ok: true; readonly cartridge: PublishedCartridge }
  | { readonly ok: false; readonly error: PublishError }

export type PublishError =
  | 'EMPTY_CODE'
  | 'CART_TOO_LARGE'
  | 'PALETTE_OVERFLOW'
  | 'TOO_MANY_SPRITES'
  | 'COMPILATION_ERROR'
  | 'SOURCE_TOO_LARGE'
  | 'NO_CHANGES'
  | 'ORGANIZATION_CART_LIMIT'
  | 'ORGANIZATION_STORAGE_LIMIT'

export type CompileResult =
  | { readonly ok: true; readonly luaBytecode: string; readonly warnings: readonly string[] }
  | { readonly ok: false; readonly error: string; readonly line: number; readonly column: number }

export type RunResult =
  | { readonly ok: true; readonly frames: readonly Frame[]; readonly audioBuffers: readonly AudioBuffer[] }
  | { readonly ok: false; readonly error: RuntimeError }

export type RuntimeError =
  | { readonly type: 'SYNTAX'; readonly message: string; readonly line: number }
  | { readonly type: 'RUNTIME'; readonly message: string; readonly line: number }
  | { readonly type: 'MEMORY'; readonly message: string; readonly requestedBytes: number }
  | { readonly type: 'TIMEOUT'; readonly message: string; readonly durationMs: number }
  | { readonly type: 'INFINITE_LOOP'; readonly message: string }

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// VM Runtime Types
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type Frame = {
  readonly pixels: Uint8Array          // RGBA pixel data (resolution.width * resolution.height * 4)
  readonly width: number
  readonly height: number
  readonly frameNumber: number
  readonly timestampMs: number
}

export type AudioBuffer = {
  readonly samples: Int16Array         // interleaved stereo
  readonly sampleRate: number
  readonly channelCount: number        // 1 or 2
  readonly frameNumber: number
}

export type VMState = {
  readonly memory: Uint8Array          // 128KB main RAM
  readonly vram: Uint8Array            // 64KB video RAM
  readonly oam: Uint8Array             // 544 bytes (sprite attributes)
  readonly cgram: Uint8Array           // 512 bytes (palette cache)
  readonly pc: number                  // program counter
  readonly cycles: number              // total cycles elapsed
  readonly scanline: number            // current scanline (0..261)
  readonly frameReady: boolean
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Cartridge Binary Format (.fennelcart)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export const CART_MAGIC = 0x464E4C43  // 'FNLC' in little-endian
export const CART_VERSION = 1

export type CartHeader = {
  readonly magic: number               // always CART_MAGIC
  readonly version: number             // format version
  readonly cartridgeId: CartridgeId
  readonly title: string               // UTF-8, max 64 bytes
  readonly resolution: Resolution
  readonly paletteSize: number         // 1..256
  readonly spriteCount: number         // 0..128
  readonly sampleCount: number         // 0..255
  readonly mapPresent: boolean
  readonly mapWidth: number
  readonly mapHeight: number
  readonly fennelSourceSize: number    // 0 if compiled-only
  readonly luaBytecodeSize: number
  readonly totalSize: number           // bytes
  readonly checksum: number            // CRC32
}
