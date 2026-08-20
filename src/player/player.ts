// =============================================================================
// Web Player — Embeddable SNES Fantasy VM runtime for browsers
// =============================================================================

import type { Resolution, Palette, Frame, AudioBuffer } from '../types/index.ts'
import { SNES, paletteColorToHex } from '../types/index.ts'

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Player Configuration
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type PlayerConfig = {
  readonly cartridgeId: string
  readonly resolution: Resolution
  readonly autoplay: boolean
  readonly muted: boolean
  readonly scale: number              // integer scale factor (1, 2, 3...)
  readonly showControls: boolean
  readonly analyticsEndpoint: string | null
  readonly apiKey: string | null
}

export function createDefaultConfig(cartridgeId: string): PlayerConfig {
  return {
    cartridgeId,
    resolution: { width: 256, height: 224, mode: 'standard' },
    autoplay: false,
    muted: false,
    scale: 2,
    showControls: true,
    analyticsEndpoint: null,
    apiKey: null,
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Canvas Renderer
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export class CanvasRenderer {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly imageData: ImageData

  constructor(canvas: HTMLCanvasElement, resolution: Resolution) {
    this.canvas = canvas
    this.canvas.width = resolution.width
    this.canvas.height = resolution.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Could not get 2D context')
    this.ctx = ctx
    this.ctx.imageSmoothingEnabled = false
    this.imageData = ctx.createImageData(resolution.width, resolution.height)
  }

  public renderFrame(frame: Frame): void {
    const { width, height, pixels } = frame
    const data = this.imageData.data
    for (let i = 0; i < width * height; i++) {
      const srcIdx = i * 4
      const dstIdx = i * 4
      data[dstIdx] = pixels[srcIdx] ?? 0
      data[dstIdx + 1] = pixels[srcIdx + 1] ?? 0
      data[dstIdx + 2] = pixels[srcIdx + 2] ?? 0
      data[dstIdx + 3] = pixels[srcIdx + 3] ?? 0
    }
    this.ctx.putImageData(this.imageData, 0, 0)
  }

  public clear(color: string = '#000000'): void {
    this.ctx.fillStyle = color
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Audio Renderer
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export class WebAudioRenderer {
  private readonly context: AudioContext
  private readonly sampleRate: number
  private gainNode: GainNode
  private muted: boolean = false

  constructor(sampleRate: number = 32000) {
    this.context = new AudioContext({ sampleRate })
    this.sampleRate = sampleRate
    this.gainNode = this.context.createGain()
    this.gainNode.connect(this.context.destination)
  }

  public resume(): void {
    if (this.context.state === 'suspended') {
      this.context.resume()
    }
  }

  public renderBuffer(buffer: AudioBuffer): void {
    if (this.muted) return
    const audioBuffer = this.context.createBuffer(
      buffer.channelCount,
      buffer.samples.length / buffer.channelCount,
      buffer.sampleRate
    )

    for (let ch = 0; ch < buffer.channelCount; ch++) {
      const channelData = audioBuffer.getChannelData(ch)
      for (let i = 0; i < channelData.length; i++) {
        channelData[i] = (buffer.samples[i * buffer.channelCount + ch] ?? 0) / 32768
      }
    }

    const source = this.context.createBufferSource()
    source.buffer = audioBuffer
    source.connect(this.gainNode)
    source.start()
  }

  public setMuted(muted: boolean): void {
    this.muted = muted
    this.gainNode.gain.value = muted ? 0 : 1
  }

  public setVolume(volume: number): void {
    this.gainNode.gain.value = Math.max(0, Math.min(1, volume))
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Input Handler — Maps keyboard to SNES controller
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type SNESButton =
  | 'up' | 'down' | 'left' | 'right'
  | 'a' | 'b' | 'x' | 'y'
  | 'l' | 'r'
  | 'start' | 'select'

const DEFAULT_KEYMAP: Record<string, SNESButton> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  z: 'a',
  x: 'b',
  c: 'x',
  v: 'y',
  q: 'l',
  e: 'r',
  Enter: 'start',
  Shift: 'select',
}

export class InputHandler {
  private readonly state: Record<SNESButton, boolean> = {
    up: false, down: false, left: false, right: false,
    a: false, b: false, x: false, y: false,
    l: false, r: false, start: false, select: false,
  }
  private readonly keymap: Record<string, SNESButton>
  private onButtonDown?: ((button: SNESButton) => void) | undefined
  private onButtonUp?: ((button: SNESButton) => void) | undefined

  constructor(keymap: Record<string, SNESButton> = DEFAULT_KEYMAP) {
    this.keymap = keymap
    this.handleKeyDown = this.handleKeyDown.bind(this)
    this.handleKeyUp = this.handleKeyUp.bind(this)
  }

  public attach(target: HTMLElement | Window = window): void {
    target.addEventListener('keydown', this.handleKeyDown as EventListener)
    target.addEventListener('keyup', this.handleKeyUp as EventListener)
  }

  public detach(target: HTMLElement | Window = window): void {
    target.removeEventListener('keydown', this.handleKeyDown as EventListener)
    target.removeEventListener('keyup', this.handleKeyUp as EventListener)
  }

  public isPressed(button: SNESButton): boolean {
    return this.state[button]
  }

  public getButtonState(): Readonly<Record<SNESButton, boolean>> {
    return this.state
  }

  public setCallbacks(
    onDown?: ((button: SNESButton) => void) | undefined,
    onUp?: ((button: SNESButton) => void) | undefined
  ): void {
    this.onButtonDown = onDown
    this.onButtonUp = onUp
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const button = this.keymap[e.key]
    if (button && !this.state[button]) {
      this.state[button] = true
      this.onButtonDown?.(button)
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    const button = this.keymap[e.key]
    if (button && this.state[button]) {
      this.state[button] = false
      this.onButtonUp?.(button)
    }
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Analytics Tracker
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export class AnalyticsTracker {
  private readonly endpoint: string | null
  private readonly apiKey: string | null
  private readonly cartridgeId: string
  private startTime: number = 0
  private impressions: number = 0
  private plays: number = 0
  private completed: boolean = false
  private converted: boolean = false
  private durationMs: number = 0

  constructor(cartridgeId: string, endpoint: string | null, apiKey: string | null) {
    this.cartridgeId = cartridgeId
    this.endpoint = endpoint
    this.apiKey = apiKey
  }

  public trackImpression(): void {
    this.impressions++
    this.send({
      type: 'impression',
      cartridgeId: this.cartridgeId,
      timestamp: Date.now(),
    })
  }

  public trackPlay(): void {
    this.plays++
    this.startTime = performance.now()
    this.send({
      type: 'play',
      cartridgeId: this.cartridgeId,
      timestamp: Date.now(),
    })
  }

  public trackCompletion(): void {
    this.completed = true
    this.durationMs = performance.now() - this.startTime
    this.send({
      type: 'completion',
      cartridgeId: this.cartridgeId,
      durationMs: this.durationMs,
      timestamp: Date.now(),
    })
  }

  public trackConversion(): void {
    this.converted = true
    this.send({
      type: 'conversion',
      cartridgeId: this.cartridgeId,
      timestamp: Date.now(),
    })
  }

  private send(event: Record<string, unknown>): void {
    if (!this.endpoint) return
    navigator.sendBeacon(this.endpoint, JSON.stringify({
      ...event,
      apiKey: this.apiKey,
    }))
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Main Player — Orchestrates rendering, audio, input, and analytics
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export class FennelVMPlayer {
  private readonly config: PlayerConfig
  private renderer: CanvasRenderer | null = null
  private audioRenderer: WebAudioRenderer | null = null
  private inputHandler: InputHandler | null = null
  private analytics: AnalyticsTracker
  private rafId: number = 0
  private running: boolean = false
  private frameCount: number = 0
  private startTime: number = 0

  constructor(config: PlayerConfig) {
    this.config = config
    this.analytics = new AnalyticsTracker(
      config.cartridgeId,
      config.analyticsEndpoint,
      config.apiKey
    )
  }

  public attachTo(container: HTMLElement): void {
    const canvas = document.createElement('canvas')
    canvas.style.width = `${this.config.resolution.width * this.config.scale}px`
    canvas.style.height = `${this.config.resolution.height * this.config.scale}px`
    canvas.style.imageRendering = 'pixelated'
    canvas.style.border = '1px solid #333'
    canvas.style.background = '#000'

    container.appendChild(canvas)
    this.renderer = new CanvasRenderer(canvas, this.config.resolution)
    this.inputHandler = new InputHandler()
    this.inputHandler.attach()
    this.audioRenderer = new WebAudioRenderer()

    // Track impression
    this.analytics.trackImpression()

    // Auto-play if configured
    if (this.config.autoplay) {
      this.start()
    }
  }

  public start(): void {
    if (this.running) return
    this.running = true
    this.startTime = performance.now()
    this.analytics.trackPlay()
    this.audioRenderer?.resume()
    this.loop()
  }

  public stop(): void {
    this.running = false
    cancelAnimationFrame(this.rafId)
  }

  public destroy(): void {
    this.stop()
    this.inputHandler?.detach()
  }

  private loop = (): void => {
    if (!this.running) return

    // Check frame timing (target ~60fps for SNES)
    const now = performance.now()
    const elapsed = now - this.startTime
    const targetFrames = Math.floor(elapsed / (1000 / 60))

    while (this.frameCount < targetFrames) {
      this.updateFrame()
      this.frameCount++
    }

    this.rafId = requestAnimationFrame(this.loop)
  }

  private updateFrame(): void {
    if (!this.renderer) return

    // In production: execute Lua bytecode for this frame
    // For now: clear screen and draw test pattern
    this.renderer.clear('#1a1a2e')

    // Render would happen here: Lua _update() and _draw() callbacks
    // The Lua VM produces frames which the renderer displays
  }
}
