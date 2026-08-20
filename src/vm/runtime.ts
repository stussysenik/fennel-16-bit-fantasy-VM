// =============================================================================
// SNES Fantasy VM — Runtime
// The actual emulation core. Lua bytecode executes against this.
// =============================================================================

import {
  SNES,
  type Resolution,
  type Palette,
  type Sprite,
  type Sample,
  type TileMap,
  type VMState,
  type Frame,
  type AudioBuffer,
  type RuntimeError,
  createResolution,
  paletteColorToHex,
} from '../types/index.ts'

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Display Renderer
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export class Display {
  public readonly width: number
  public readonly height: number
  private readonly framebuffer: Uint8Array  // RGBA
  private paletteCache: string[] = []

  constructor(resolution: Resolution) {
    this.width = resolution.width
    this.height = resolution.height
    this.framebuffer = new Uint8Array(this.width * this.height * 4)
  }

  public updatePalette(palette: Palette): void {
    this.paletteCache = palette.colors.map(c => paletteColorToHex(c))
  }

  public clear(colorIndex: number = 0): void {
    const hex = this.paletteCache[colorIndex] ?? '#000000'
    const r = parseInt(hex.slice(1, 3), 16)
    const g = parseInt(hex.slice(3, 5), 16)
    const b = parseInt(hex.slice(5, 7), 16)
    for (let i = 0; i < this.framebuffer.length; i += 4) {
      this.framebuffer[i] = r
      this.framebuffer[i + 1] = g
      this.framebuffer[i + 2] = b
      this.framebuffer[i + 3] = 255
    }
  }

  public drawPixel(x: number, y: number, colorIndex: number): void {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return
    const hex = this.paletteCache[colorIndex] ?? '#000000'
    const r = parseInt(hex.slice(1, 3), 16)
    const g = parseInt(hex.slice(3, 5), 16)
    const b = parseInt(hex.slice(5, 7), 16)
    const idx = (y * this.width + x) * 4
    this.framebuffer[idx] = r
    this.framebuffer[idx + 1] = g
    this.framebuffer[idx + 2] = b
    this.framebuffer[idx + 3] = 255
  }

  public drawSprite(
    sprite: Sprite,
    dx: number,
    dy: number,
    paletteOffset: number = 0
  ): void {
    for (let sy = 0; sy < sprite.height; sy++) {
      for (let sx = 0; sx < sprite.width; sx++) {
        const pixelIdx = sy * sprite.width + sx
        const colorIndex = sprite.pixels[pixelIdx]
        if (colorIndex === undefined || colorIndex === 0) continue  // 0 = transparent
        this.drawPixel(dx + sx, dy + sy, colorIndex + paletteOffset)
      }
    }
  }

  public drawTileMap(
    map: TileMap,
    tileSize: number,
    cameraX: number = 0,
    cameraY: number = 0
  ): void {
    // Render visible tiles based on camera position
    const startTileX = Math.floor(cameraX / tileSize)
    const startTileY = Math.floor(cameraY / tileSize)
    const endTileX = Math.min(startTileX + Math.ceil(this.width / tileSize) + 1, map.width)
    const endTileY = Math.min(startTileY + Math.ceil(this.height / tileSize) + 1, map.height)

    for (let ty = startTileY; ty < endTileY; ty++) {
      for (let tx = startTileX; tx < endTileX; tx++) {
        if (tx < 0 || ty < 0) continue
        const tileIndex = map.tiles[ty * map.width + tx]
        if (tileIndex === undefined || tileIndex === 0) continue
        const screenX = tx * tileSize - cameraX
        const screenY = ty * tileSize - cameraY
        // Draw tile (simplified — real impl would look up tile data)
        for (let py = 0; py < tileSize; py++) {
          for (let px = 0; px < tileSize; px++) {
            this.drawPixel(screenX + px, screenY + py, tileIndex % 16)
          }
        }
      }
    }
  }

  public getFrame(): Frame {
    return {
      pixels: new Uint8Array(this.framebuffer),
      width: this.width,
      height: this.height,
      frameNumber: 0,
      timestampMs: performance.now(),
    }
  }

  public getPixels(): Uint8Array {
    return this.framebuffer
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Audio Engine
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export class AudioEngine {
  private readonly channels: (Sample | null)[] = new Array(SNES.MAX_AUDIO_CHANNELS).fill(null)
  private readonly activeChannels: boolean[] = new Array(SNES.MAX_AUDIO_CHANNELS).fill(false)
  private readonly channelPositions: number[] = new Array(SNES.MAX_AUDIO_CHANNELS).fill(0)

  public loadSample(channel: number, sample: Sample): RuntimeError | null {
    if (channel < 0 || channel >= SNES.MAX_AUDIO_CHANNELS) {
      return { type: 'RUNTIME', message: `Channel ${channel} out of range (0-7)`, line: 0 }
    }
    this.channels[channel] = sample
    return null
  }

  public play(channel: number, loop: boolean = false): RuntimeError | null {
    if (channel < 0 || channel >= SNES.MAX_AUDIO_CHANNELS) {
      return { type: 'RUNTIME', message: `Channel ${channel} out of range (0-7)`, line: 0 }
    }
    this.activeChannels[channel] = true
    this.channelPositions[channel] = 0
    return null
  }

  public stop(channel: number): void {
    if (channel >= 0 && channel < SNES.MAX_AUDIO_CHANNELS) {
      this.activeChannels[channel] = false
      this.channelPositions[channel] = 0
    }
  }

  public stopAll(): void {
    this.activeChannels.fill(false)
    this.channelPositions.fill(0)
  }

  public renderSamples(numSamples: number, sampleRate: number = 32000): AudioBuffer {
    const output = new Int16Array(numSamples * 2)  // stereo
    const samplesPerChannel = Math.floor(sampleRate / 60)  // ~60fps audio

    for (let ch = 0; ch < SNES.MAX_AUDIO_CHANNELS; ch++) {
      if (!this.activeChannels[ch]) continue
      const sample = this.channels[ch]
      if (!sample) continue

      const step = sample.sampleRate / sampleRate
      let currentPos = this.channelPositions[ch] ?? 0
      for (let i = 0; i < samplesPerChannel; i++) {
        const sampleIdx = Math.floor(currentPos)
        if (sampleIdx >= sample.samples.length) {
          this.activeChannels[ch] = false
          break
        }
        const s = sample.samples[sampleIdx] ?? 0
        const outIdx = i * 2
        // Mix into stereo output (simple accumulation)
        const left = output[outIdx] ?? 0
        const right = output[outIdx + 1] ?? 0
        output[outIdx] = Math.max(-32768, Math.min(32767, left + s))
        output[outIdx + 1] = Math.max(-32768, Math.min(32767, right + s))
        currentPos += step
      }
      this.channelPositions[ch] = currentPos
    }

    return {
      samples: output,
      sampleRate,
      channelCount: 2,
      frameNumber: 0,
    }
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// VM State
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export class VirtualMachine {
  private state: VMState
  private readonly display: Display
  private readonly audio: AudioEngine
  private luaState: Record<string, unknown> = {}
  private frameCount: number = 0
  private running: boolean = false

  constructor(resolution: Resolution) {
    this.display = new Display(resolution)
    this.audio = new AudioEngine()
    this.state = {
      memory: new Uint8Array(SNES.MAX_MAIN_RAM_BYTES),
      vram: new Uint8Array(SNES.MAX_VRAM_BYTES),
      oam: new Uint8Array(544),
      cgram: new Uint8Array(512),
      pc: 0,
      cycles: 0,
      scanline: 0,
      frameReady: false,
    }
  }

  public getDisplay(): Display {
    return this.display
  }

  public getAudio(): AudioEngine {
    return this.audio
  }

  public getState(): Readonly<VMState> {
    return this.state
  }

  public getMemory(): Uint8Array {
    return this.state.memory
  }

  public getVRAM(): Uint8Array {
    return this.state.vram
  }

  public reset(): void {
    this.state.memory.fill(0)
    this.state.vram.fill(0)
    this.state.oam.fill(0)
    this.state.cgram.fill(0)
    this.state = {
      ...this.state,
      pc: 0,
      cycles: 0,
      scanline: 0,
      frameReady: false,
    }
    this.frameCount = 0
    this.luaState = {}
    this.audio.stopAll()
    this.display.clear()
  }

  public step(cycles: number): void {
    this.state = { ...this.state, cycles: this.state.cycles + cycles }
    // Simplified: ~341 cycles per scanline, 262 scanlines per frame
    const totalCyclesPerFrame = 341 * 262
    if (this.state.cycles >= totalCyclesPerFrame) {
      this.state = { ...this.state, cycles: this.state.cycles - totalCyclesPerFrame, frameReady: true }
      this.frameCount++
    }
  }

  public isFrameReady(): boolean {
    return this.state.frameReady
  }

  public acknowledgeFrame(): void {
    this.state = { ...this.state, frameReady: false }
  }

  public getFrameCount(): number {
    return this.frameCount
  }

  // Memory-mapped I/O — Lua reads/writes these addresses to interact with hardware
  public readByte(address: number): number {
    return this.state.memory[address & 0xFFFF] ?? 0
  }

  public writeByte(address: number, value: number): void {
    this.state.memory[address & 0xFFFF] = value & 0xFF
  }

  public readWord(address: number): number {
    const lo = this.readByte(address)
    const hi = this.readByte(address + 1)
    return (hi << 8) | lo
  }

  public writeWord(address: number, value: number): void {
    this.writeByte(address, value & 0xFF)
    this.writeByte(address + 1, (value >> 8) & 0xFF)
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Cartridge Loader
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

import { CART_MAGIC, CART_VERSION, type CartHeader, type Cartridge } from '../types/index.ts'

export function validateCartHeader(header: CartHeader): RuntimeError | null {
  if (header.magic !== CART_MAGIC) {
    return { type: 'RUNTIME', message: 'Invalid cartridge magic number', line: 0 }
  }
  if (header.version !== CART_VERSION) {
    return { type: 'RUNTIME', message: `Unsupported cartridge version: ${header.version}`, line: 0 }
  }
  if (header.paletteSize > SNES.MAX_PALETTE_COLORS) {
    return { type: 'RUNTIME', message: `Palette too large: ${header.paletteSize}`, line: 0 }
  }
  if (header.spriteCount > SNES.MAX_SPRITES) {
    return { type: 'RUNTIME', message: `Too many sprites: ${header.spriteCount}`, line: 0 }
  }
  return null
}

export function estimateCartridgeSize(cartridge: Cartridge): number {
  if (cartridge.__tag === 'Archived') {
    return 64
  }

  let size = 64  // header

  // Palette: 2 bytes per color
  size += cartridge.palette.colors.length * 2

  // Sprites: pixels + metadata
  for (const sprite of cartridge.sprites) {
    size += 2 + (sprite.width * sprite.height) / 2  // 4-bit pixels packed
  }

  // Samples: 2 bytes per sample
  for (const sample of cartridge.samples) {
    size += 4 + sample.samples.length * 2  // sampleRate + data
  }

  // Map
  if (cartridge.map) {
    size += 4 + cartridge.map.tiles.length * 2
  }

  // Code
  if ('fennelCode' in cartridge && cartridge.fennelCode) {
    size += cartridge.fennelCode.length
  }
  if ('luaBytecode' in cartridge && cartridge.luaBytecode) {
    size += cartridge.luaBytecode.length
  }

  return size
}

export function canPublish(cartridge: Cartridge): { ok: boolean; reason?: string } {
  if (cartridge.__tag === 'Archived') {
    return { ok: false, reason: 'Archived cartridges cannot be published' }
  }
  const size = estimateCartridgeSize(cartridge)
  if (size > SNES.MAX_CART_SIZE_BYTES) {
    return { ok: false, reason: `Cartridge too large: ${size} bytes (max ${SNES.MAX_CART_SIZE_BYTES})` }
  }
  if (cartridge.palette.colors.length > SNES.MAX_PALETTE_COLORS) {
    return { ok: false, reason: `Palette too large: ${cartridge.palette.colors.length} colors` }
  }
  if (cartridge.sprites.length > SNES.MAX_SPRITES) {
    return { ok: false, reason: `Too many sprites: ${cartridge.sprites.length}` }
  }
  return { ok: true }
}
