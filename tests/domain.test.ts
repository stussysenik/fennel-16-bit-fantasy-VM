// =============================================================================
// Tests — Domain Model Invariants
// =============================================================================

import { test, expect, describe } from 'bun:test'

import {
  type Resolution,
  type Palette,
  type PaletteColor,
  type Sprite,
  type Sample,
  type TileMap,
  type SemVer,
  type CartridgeId,
  type OrganizationId,
  type UserId,
  SNES,
  createResolution,
  getStandardResolution,
  createPaletteColor,
  createPaletteColorFromHex,
  paletteColorToHex,
  createPalette,
  createDefaultPalette,
  createSprite,
  createEmptySprite,
  createSample,
  createTileMap,
  createEmptyTileMap,
  createSemVer,
  incrementMinor,
  incrementPatch,
  semVerToString,
  createCartridgeId,
  createOrganizationId,
  createUserId,
  PLAN_LIMITS,
  ROLE_PERMISSIONS,
  hasPermission,
  type Role,
  type Permission,
} from '../src/types/index.ts'

import { Display, AudioEngine, VirtualMachine, estimateCartridgeSize, canPublish } from '../src/vm/runtime.ts'
import { FennelCompiler } from '../src/compiler/fennel.ts'

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Resolution Tests
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('Resolution', () => {
  test('only valid SNES modes are accepted', () => {
    expect(createResolution(256, 224)).toEqual({ width: 256, height: 224, mode: 'standard' })
    expect(createResolution(512, 448)).toEqual({ width: 512, height: 448, mode: 'hires' })
    expect(createResolution(256, 240)).toEqual({ width: 256, height: 240, mode: 'overscan' })
  })

  test('invalid resolutions return null', () => {
    expect(createResolution(300, 200)).toBeNull()
    expect(createResolution(0, 0)).toBeNull()
    expect(createResolution(800, 600)).toBeNull()
  })

  test('getStandardResolution returns 256x224', () => {
    const res = getStandardResolution()
    expect(res.width).toBe(256)
    expect(res.height).toBe(224)
    expect(res.mode).toBe('standard')
  })
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Palette Color Tests
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('PaletteColor', () => {
  test('creates from BGR components (5-bit each)', () => {
    expect(createPaletteColor(0, 0, 0)).toBe(0 as PaletteColor)
    expect(createPaletteColor(31, 31, 31)).toBe(0x7FFF as PaletteColor)  // max white
    expect(createPaletteColor(0, 0, 31)).toBe(31 as PaletteColor)         // red only
    expect(createPaletteColor(0, 31, 0)).toBe((31 << 5) as PaletteColor)     // green only
    expect(createPaletteColor(31, 0, 0)).toBe((31 << 10) as PaletteColor)    // blue only
  })

  test('rejects out-of-range values', () => {
    expect(createPaletteColor(32, 0, 0)).toBeNull()
    expect(createPaletteColor(-1, 0, 0)).toBeNull()
    expect(createPaletteColor(0, 0, 100)).toBeNull()
  })

  test('converts from hex', () => {
    const red = createPaletteColorFromHex(0xFF0000)
    expect(red).not.toBeNull()
    expect(paletteColorToHex(red!)).toBe('#ff0000')

    const green = createPaletteColorFromHex(0x00FF00)
    expect(green).not.toBeNull()
    expect(paletteColorToHex(green!)).toBe('#00ff00')
  })

  test('rejects invalid hex values', () => {
    expect(createPaletteColorFromHex(-1)).toBeNull()
    expect(createPaletteColorFromHex(0x1000000)).toBeNull()  // > 24-bit
  })
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Palette Tests
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('Palette', () => {
  test('creates palette with up to 256 colors', () => {
    const colors = Array.from({ length: 256 }, (_, i) => i) as PaletteColor[]
    const palette = createPalette(colors)
    expect(palette).not.toBeNull()
    expect(palette!.colors.length).toBe(256)
  })

  test('rejects empty palette', () => {
    expect(createPalette([])).toBeNull()
  })

  test('rejects palette with >256 colors', () => {
    const colors = Array.from({ length: 257 }, (_, i) => i) as PaletteColor[]
    expect(createPalette(colors)).toBeNull()
  })

  test('default palette has 256 colors', () => {
    const palette = createDefaultPalette()
    expect(palette.colors.length).toBe(256)
  })
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Sprite Tests
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('Sprite', () => {
  test('creates 8x8 sprite', () => {
    const pixels = new Array(64).fill(1) as Sprite['pixels']
    const sprite = createSprite(8, 8, pixels)
    expect(sprite).not.toBeNull()
    expect(sprite!.width).toBe(8)
    expect(sprite!.height).toBe(8)
  })

  test('creates 16x16 sprite', () => {
    const pixels = new Array(256).fill(2) as Sprite['pixels']
    const sprite = createSprite(16, 16, pixels)
    expect(sprite).not.toBeNull()
    expect(sprite!.pixels.length).toBe(256)
  })

  test('rejects wrong pixel count', () => {
    const pixels = new Array(100).fill(1) as Sprite['pixels']
    expect(createSprite(8, 8, pixels)).toBeNull()  // should be 64
  })

  test('rejects invalid pixel values (>15)', () => {
    const pixels = new Array(64).fill(16) as Sprite['pixels']  // 16 > 15 (max 4-bit)
    expect(createSprite(8, 8, pixels)).toBeNull()
  })

  test('creates empty sprite', () => {
    const sprite = createEmptySprite(8)
    expect(sprite.width).toBe(8)
    expect(sprite.height).toBe(8)
    expect(sprite.pixels.length).toBe(64)
    expect(sprite.pixels.every(p => p === 0)).toBe(true)
  })
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Sample Tests
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('Sample', () => {
  test('creates sample with supported sample rate', () => {
    const samples = [0, 1000, -1000, 32767, -32768]
    const sample = createSample(samples, 32000)
    expect(sample).not.toBeNull()
    expect(sample!.sampleRate).toBe(32000)
  })

  test('rejects unsupported sample rate', () => {
    expect(createSample([0], 44100)).toBeNull()  // CD rate, not SNES
    expect(createSample([0], 48000)).toBeNull()
  })

  test('rejects out-of-range values', () => {
    expect(createSample([32768], 32000)).toBeNull()   // > 16-bit max
    expect(createSample([-32769], 32000)).toBeNull()  // < 16-bit min
  })
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TileMap Tests
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('TileMap', () => {
  test('creates valid tile map', () => {
    const tiles = new Array(100).fill(0)
    const map = createTileMap(10, 10, tiles)
    expect(map).not.toBeNull()
    expect(map!.width).toBe(10)
    expect(map!.height).toBe(10)
  })

  test('rejects wrong tile count', () => {
    const tiles = new Array(50).fill(0)
    expect(createTileMap(10, 10, tiles)).toBeNull()  // should be 100
  })

  test('rejects oversized map', () => {
    const tiles = new Array(1025 * 1025).fill(0)
    expect(createTileMap(1025, 1025, tiles)).toBeNull()  // > MAX_MAP_WIDTH
  })

  test('creates empty tile map', () => {
    const map = createEmptyTileMap(32, 24)
    expect(map).not.toBeNull()
    expect(map!.tiles.length).toBe(32 * 24)
  })
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// SemVer Tests
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('SemVer', () => {
  test('creates valid version', () => {
    expect(createSemVer(1, 2, 3)).toEqual({ major: 1, minor: 2, patch: 3 })
    expect(createSemVer(0, 0, 1)).toEqual({ major: 0, minor: 0, patch: 1 })
  })

  test('rejects negative values', () => {
    expect(createSemVer(-1, 0, 0)).toBeNull()
    expect(createSemVer(0, -1, 0)).toBeNull()
  })

  test('rejects non-integers', () => {
    expect(createSemVer(1.5, 0, 0)).toBeNull()
  })

  test('increments minor version', () => {
    const v = createSemVer(1, 2, 3)!
    expect(incrementMinor(v)).toEqual({ major: 1, minor: 3, patch: 0 })
  })

  test('increments patch version', () => {
    const v = createSemVer(1, 2, 3)!
    expect(incrementPatch(v)).toEqual({ major: 1, minor: 2, patch: 4 })
  })

  test('converts to string', () => {
    expect(semVerToString({ major: 1, minor: 2, patch: 3 })).toBe('1.2.3')
  })
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Branded Types Tests
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('Branded IDs', () => {
  test('creates valid CartridgeId', () => {
    const id = createCartridgeId('c_abc123def456')
    expect(id).toBe('c_abc123def456' as CartridgeId)
  })

  test('rejects invalid CartridgeId format', () => {
    expect(() => createCartridgeId('invalid')).toThrow()
    expect(() => createCartridgeId('x_abc123')).toThrow()  // wrong prefix
  })

  test('creates valid OrganizationId', () => {
    const id = createOrganizationId('org_abc123def456')
    expect(id).toBe('org_abc123def456' as OrganizationId)
  })

  test('creates valid UserId', () => {
    const id = createUserId('u_abc123def456')
    expect(id).toBe('u_abc123def456' as UserId)
  })
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Plan Limits Tests
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('Plan Limits', () => {
  test('free plan has limits', () => {
    expect(PLAN_LIMITS.free.maxCartridges).toBe(3)
    expect(PLAN_LIMITS.free.canHideSource).toBe(false)
    expect(PLAN_LIMITS.free.maxCollaborators).toBe(1)
  })

  test('pro plan has higher limits', () => {
    expect(PLAN_LIMITS.pro.maxCartridges).toBe(50)
    expect(PLAN_LIMITS.pro.canHideSource).toBe(true)
    expect(PLAN_LIMITS.pro.maxCollaborators).toBe(10)
  })

  test('enterprise plan is unlimited', () => {
    expect(PLAN_LIMITS.enterprise.maxCartridges).toBe(Infinity)
    expect(PLAN_LIMITS.enterprise.maxCollaborators).toBe(Infinity)
    expect(PLAN_LIMITS.enterprise.customDomain).toBe(true)
  })
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Permission Tests
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('Permissions', () => {
  test('owner has all permissions', () => {
    const allPermissions: Permission[] = [
      'cartridge:create', 'cartridge:read', 'cartridge:update', 'cartridge:delete',
      'cartridge:publish', 'cartridge:unpublish',
      'analytics:read', 'analytics:export',
      'members:invite', 'members:remove',
      'organization:manage', 'billing:manage',
    ]
    for (const perm of allPermissions) {
      expect(hasPermission('owner', perm)).toBe(true)
    }
  })

  test('viewer has read-only permissions', () => {
    expect(hasPermission('viewer', 'cartridge:read')).toBe(true)
    expect(hasPermission('viewer', 'analytics:read')).toBe(true)
    expect(hasPermission('viewer', 'cartridge:create')).toBe(false)
    expect(hasPermission('viewer', 'cartridge:update')).toBe(false)
    expect(hasPermission('viewer', 'cartridge:publish')).toBe(false)
  })

  test('editor can create and update but not manage members', () => {
    expect(hasPermission('editor', 'cartridge:create')).toBe(true)
    expect(hasPermission('editor', 'cartridge:update')).toBe(true)
    expect(hasPermission('editor', 'cartridge:publish')).toBe(true)
    expect(hasPermission('editor', 'members:invite')).toBe(false)
    expect(hasPermission('editor', 'organization:manage')).toBe(false)
  })

  test('admin can manage members but not billing', () => {
    expect(hasPermission('admin', 'members:invite')).toBe(true)
    expect(hasPermission('admin', 'members:remove')).toBe(true)
    expect(hasPermission('admin', 'billing:manage')).toBe(false)
  })
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Compiler Tests
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('FennelCompiler', () => {
  const compiler = new FennelCompiler()

  test('compiles valid Fennel', () => {
    const result = compiler.compile('(print "hello")')
    expect(result.ok).toBe(true)
  })

  test('rejects empty source', () => {
    const result = compiler.compile('')
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toBe('Empty Fennel source')
    }
  })

  test('rejects oversized source', () => {
    const bigSource = ';; ' + 'x'.repeat(70000)
    const result = compiler.compile(bigSource)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain('too large')
    }
  })

  test('validates balanced parentheses', () => {
    const result = compiler.validate('(fn foo [] (print "ok"))')
    expect(result.valid).toBe(true)
  })

  test('detects unbalanced parentheses', () => {
    const result = compiler.validate('(fn foo [] (print "ok")')
    expect(result.valid).toBe(false)
    expect(result.errors.length).toBeGreaterThan(0)
  })

  test('detects unbalanced brackets', () => {
    const result = compiler.validate('(let [x 10 (print x))')
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('bracket'))).toBe(true)
  })

  test('warns about (def instead of (set', () => {
    const result = compiler.validate('(def x 10)')
    expect(result.valid).toBe(false)
    expect(result.errors.some(e => e.includes('(set'))).toBe(true)
  })
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// VM Runtime Tests
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('VirtualMachine', () => {
  const vm = new VirtualMachine(getStandardResolution())

  test('initializes with correct memory sizes', () => {
    expect(vm.getMemory().length).toBe(SNES.MAX_MAIN_RAM_BYTES)
    expect(vm.getState().pc).toBe(0)
    expect(vm.getState().cycles).toBe(0)
  })

  test('can read/write memory', () => {
    vm.writeByte(0x1000, 42)
    expect(vm.readByte(0x1000)).toBe(42)
  })

  test('can read/write words (16-bit)', () => {
    vm.writeWord(0x2000, 0x1234)
    expect(vm.readWord(0x2000)).toBe(0x1234)
  })

  test('memory wraps at 64K boundary', () => {
    vm.writeByte(0xFFFF, 0xAB)
    expect(vm.readByte(0xFFFF)).toBe(0xAB)
    // Writing at 0x10000 should wrap to 0x0000
    vm.writeByte(0x10000, 0xCD)
    expect(vm.readByte(0x0000)).toBe(0xCD)
  })

  test('reset clears state', () => {
    vm.writeByte(0x1000, 42)
    vm.step(100)
    vm.reset()
    expect(vm.readByte(0x1000)).toBe(0)
    expect(vm.getState().cycles).toBe(0)
    expect(vm.getFrameCount()).toBe(0)
  })

  test('stepping advances cycles', () => {
    const before = vm.getState().cycles
    vm.step(100)
    expect(vm.getState().cycles).toBe(before + 100)
  })
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Display Tests
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('Display', () => {
  const display = new Display(getStandardResolution())

  test('creates framebuffer of correct size', () => {
    const pixels = display.getPixels()
    expect(pixels.length).toBe(256 * 224 * 4)  // RGBA
  })

  test('clear fills framebuffer', () => {
    display.clear(0)
    const pixels = display.getPixels()
    expect(pixels[0]).toBe(0)  // R
    expect(pixels[1]).toBe(0)  // G
    expect(pixels[2]).toBe(0)  // B
    expect(pixels[3]).toBe(255)  // A
  })

  test('drawPixel sets pixel color', () => {
    display.updatePalette(createDefaultPalette())
    display.clear(0)
    display.drawPixel(10, 10, 7)
    const pixels = display.getPixels()
    const idx = (10 * 256 + 10) * 4
    // With default palette, color 7 should be a grey
    expect(pixels[idx]).toBeGreaterThan(0)  // R
    expect(pixels[idx + 3]).toBe(255)  // A
  })

  test('drawPixel is bounds-safe', () => {
    // These should not crash
    display.drawPixel(-1, 0, 1)
    display.drawPixel(0, -1, 1)
    display.drawPixel(256, 0, 1)
    display.drawPixel(0, 224, 1)
    expect(true).toBe(true)  // survived
  })

  test('getFrame returns frame object', () => {
    const frame = display.getFrame()
    expect(frame.width).toBe(256)
    expect(frame.height).toBe(224)
    expect(frame.pixels.length).toBe(256 * 224 * 4)
  })
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Audio Engine Tests
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('AudioEngine', () => {
  const audio = new AudioEngine()

  test('can load sample', () => {
    const sample = createSample([0, 1000, -1000, 0], 32000)!
    const err = audio.loadSample(0, sample)
    expect(err).toBeNull()
  })

  test('rejects invalid channel', () => {
    const sample = createSample([0], 32000)!
    const err = audio.loadSample(8, sample)  // channel 8 > max 7
    expect(err).not.toBeNull()
    if (err) expect(err.type).toBe('RUNTIME')
  })

  test('can play and stop channel', () => {
    const sample = createSample([0, 1000, -1000, 0], 32000)!
    audio.loadSample(0, sample)
    expect(audio.play(0)).toBeNull()
    audio.stop(0)
    // No crash
    expect(true).toBe(true)
  })

  test('renders audio buffer', () => {
    const buffer = audio.renderSamples(1024, 32000)
    expect(buffer.samples.length).toBe(1024 * 2)  // stereo
    expect(buffer.channelCount).toBe(2)
    expect(buffer.sampleRate).toBe(32000)
  })

  test('stopAll stops all channels', () => {
    const sample = createSample([1000, -1000], 32000)!
    audio.loadSample(0, sample)
    audio.loadSample(1, sample)
    audio.play(0)
    audio.play(1)
    audio.stopAll()
    // No crash
    expect(true).toBe(true)
  })
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Cartridge Size Estimation Tests
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('estimateCartridgeSize', () => {
  test('calculates size for a minimal cartridge', () => {
    const cartridge = {
      __tag: 'Draft' as const,
      id: createCartridgeId('c_test1234567')!,
      organizationId: createOrganizationId('org_test123456')!,
      revision: 1,
      title: 'Test',
      description: '',
      resolution: getStandardResolution(),
      palette: createDefaultPalette(),
      sprites: [],
      samples: [],
      map: null,
      fennelCode: '(print "hi")',
      luaBytecode: 'print("hi")',
      visibility: 'unlisted' as const,
      sourceVisibility: 'open' as const,
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    const size = estimateCartridgeSize(cartridge)
    expect(size).toBeGreaterThan(64)  // at least header
    expect(size).toBeLessThan(SNES.MAX_CART_SIZE_BYTES)
  })

  test('cart with sprites is larger', () => {
    const cartridge = {
      __tag: 'Draft' as const,
      id: createCartridgeId('c_test1234567')!,
      organizationId: createOrganizationId('org_test123456')!,
      revision: 1,
      title: 'Test',
      description: '',
      resolution: getStandardResolution(),
      palette: createDefaultPalette(),
      sprites: [createEmptySprite(8), createEmptySprite(16)],
      samples: [],
      map: null,
      fennelCode: '',
      luaBytecode: '',
      visibility: 'unlisted' as const,
      sourceVisibility: 'open' as const,
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    const size = estimateCartridgeSize(cartridge)
    expect(size).toBeGreaterThan(64)
  })
})

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// canPublish Validation Tests
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

describe('canPublish', () => {
  test('approves a valid cartridge', () => {
    const cartridge = {
      __tag: 'Draft' as const,
      id: createCartridgeId('c_test1234567')!,
      organizationId: createOrganizationId('org_test123456')!,
      revision: 1,
      title: 'Test',
      description: '',
      resolution: getStandardResolution(),
      palette: createDefaultPalette(),
      sprites: [createEmptySprite(8)],
      samples: [],
      map: null,
      fennelCode: '(print "hi")',
      luaBytecode: 'print("hi")',
      visibility: 'unlisted' as const,
      sourceVisibility: 'open' as const,
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    const result = canPublish(cartridge)
    expect(result.ok).toBe(true)
  })

  test('rejects cartridge exceeding max size', () => {
    // Create a cartridge with huge code that exceeds 2MB
    const cartridge = {
      __tag: 'Draft' as const,
      id: createCartridgeId('c_test1234567')!,
      organizationId: createOrganizationId('org_test123456')!,
      revision: 1,
      title: 'Test',
      description: '',
      resolution: getStandardResolution(),
      palette: createDefaultPalette(),
      sprites: [],
      samples: [],
      map: null,
      fennelCode: 'x'.repeat(SNES.MAX_CART_SIZE_BYTES + 1000),
      luaBytecode: 'x'.repeat(SNES.MAX_CART_SIZE_BYTES + 1000),
      visibility: 'unlisted' as const,
      sourceVisibility: 'open' as const,
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    const result = canPublish(cartridge)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.reason).toContain('too large')
    }
  })

  test('rejects too many sprites', () => {
    const cartridge = {
      __tag: 'Draft' as const,
      id: createCartridgeId('c_test1234567')!,
      organizationId: createOrganizationId('org_test123456')!,
      revision: 1,
      title: 'Test',
      description: '',
      resolution: getStandardResolution(),
      palette: createDefaultPalette(),
      sprites: Array.from({ length: 129 }, () => createEmptySprite(8)),  // 129 > 128 max
      samples: [],
      map: null,
      fennelCode: '(print "hi")',
      luaBytecode: 'print("hi")',
      visibility: 'unlisted' as const,
      sourceVisibility: 'open' as const,
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    const result = canPublish(cartridge)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.reason).toContain('sprites')
    }
  })

  test('rejects palette overflow', () => {
    const cartridge = {
      __tag: 'Draft' as const,
      id: createCartridgeId('c_test1234567')!,
      organizationId: createOrganizationId('org_test123456')!,
      revision: 1,
      title: 'Test',
      description: '',
      resolution: getStandardResolution(),
      palette: { colors: Array.from({ length: 257 }, (_, i) => i) as unknown as Palette['colors'] },
      sprites: [],
      samples: [],
      map: null,
      fennelCode: '(print "hi")',
      luaBytecode: 'print("hi")',
      visibility: 'unlisted' as const,
      sourceVisibility: 'open' as const,
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    const result = canPublish(cartridge)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.reason).toContain('Palette')
    }
  })
})
