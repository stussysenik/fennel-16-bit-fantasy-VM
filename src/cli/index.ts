#!/usr/bin/env bun
// =============================================================================
// CLI — Command-line interface for the Fennel Fantasy VM
// =============================================================================

import { FennelVMAPI, createServer } from '../api/server.ts'
import { FennelCompiler } from '../compiler/fennel.ts'
import { getStandardResolution, createDefaultPalette } from '../types/index.ts'

const api = new FennelVMAPI()
const compiler = new FennelCompiler()

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Commands
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

const args = process.argv.slice(2)
const command = args[0]

async function main(): Promise<void> {
  switch (command) {
    case 'help':
    case '--help':
    case '-h':
      showHelp()
      break

    case 'version':
    case '--version':
    case '-v':
      console.log('Fennel Fantasy VM v0.1.0 — SNES Edition')
      break

    case 'new':
      await cmdNew(args.slice(1))
      break

    case 'compile':
      await cmdCompile(args.slice(1))
      break

    case 'run':
      await cmdRun(args.slice(1))
      break

    case 'publish':
      await cmdPublish(args.slice(1))
      break

    case 'list':
      await cmdList(args.slice(1))
      break

    case 'serve':
      await cmdServe(args.slice(1))
      break

    case 'player':
      await cmdPlayer(args.slice(1))
      break

    default:
      console.error(`Unknown command: ${command}`)
      console.error('Run "fennel-vm help" for usage.')
      process.exit(1)
  }
}

function showHelp(): void {
  console.log(`
🎮 Fennel Fantasy VM — SNES Edition

USAGE:
  fennel-vm <command> [options]

COMMANDS:
  new <name>          Create a new cartridge project
  compile [file]      Compile Fennel source to Lua
  run [file]          Run a cartridge in the local VM
  publish [file]      Publish a cartridge to the platform
  list                List your cartridges
  serve               Start the API server
  player [id]         Launch the web player
  help                Show this help
  version             Show version

EXAMPLES:
  fennel-vm new my-game
  fennel-vm compile src/main.fnl
  fennel-vm run my-game.fennelcart
  fennel-vm serve --port 3000

OPTIONS:
  --port <number>     Server port (default: 3000)
  --resolution <res>  Resolution: standard|hires|overscan (default: standard)
  --visibility <v>    Visibility: public|unlisted|private (default: unlisted)
  --hide-source       Hide Fennel source in published cartridge
  --org <id>          Organization ID
  --user <id>         User ID
`)
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Command Implementations
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

async function cmdNew(args: string[]): Promise<void> {
  const name = args[0]
  if (!name) {
    console.error('Usage: fennel-vm new <name>')
    process.exit(1)
  }

  const resolution = process.env.RESOLUTION ?? 'standard'
  const res = resolution === 'hires'
    ? { width: 512, height: 448, mode: 'hires' as const }
    : resolution === 'overscan'
      ? { width: 256, height: 240, mode: 'overscan' as const }
      : getStandardResolution()

  // Create project directory
  const fs = await import('node:fs')
  const path = await import('node:path')

  const projectDir = path.resolve(name)
  if (fs.existsSync(projectDir)) {
    console.error(`Directory already exists: ${projectDir}`)
    process.exit(1)
  }

  fs.mkdirSync(projectDir, { recursive: true })
  fs.mkdirSync(path.join(projectDir, 'src'), { recursive: true })
  fs.mkdirSync(path.join(projectDir, 'assets'), { recursive: true })
  fs.mkdirSync(path.join(projectDir, 'assets/sprites'), { recursive: true })
  fs.mkdirSync(path.join(projectDir, 'assets/audio'), { recursive: true })

  // Write project config
  const config = {
    name,
    version: '0.1.0',
    resolution: res,
    visibility: 'unlisted',
    sourceVisibility: 'open',
    createdAt: new Date().toISOString(),
  }
  fs.writeFileSync(
    path.join(projectDir, 'fennelcart.json'),
    JSON.stringify(config, null, 2)
  )

  // Write default Fennel source
  const mainFnl = `;; ${name} — Fennel Fantasy VM Cartridge
;; Resolution: ${res.width}x${res.height} (${res.mode})

;; ── State ──
(var score 0)
(var player-x 128)
(var player-y 112)

;; ── Init ──
(fn _init []
  (print "Initializing ${name}...")
  (snes.cls 0))

;; ── Update (60fps) ──
(fn _update []
  ;; Read input
  (when (snes.btn 0) (set player-x (- player-x 2)))  ; left
  (when (snes.btn 1) (set player-x (+ player-x 2)))  ; right
  (when (snes.btn 2) (set player-y (- player-y 2)))  ; up
  (when (snes.btn 3) (set player-y (+ player-y 2)))  ; down

  ;; Clamp to screen
  (set player-x (math.max 8 (math.min 248 player-x)))
  (set player-y (math.max 8 (math.min 216 player-y))))

;; ── Draw ──
(fn _draw []
  (snes.cls 0)
  ;; Draw player
  (snes.circfill player-x player-y 8 12)
  ;; Draw score
  (snes.print (.. "SCORE: " (tostring score)) 8 8 7))

;; Register callbacks
(set _G._init _init)
(set _G._update _update)
(set _G._draw _draw)
`
  fs.writeFileSync(path.join(projectDir, 'src', 'main.fnl'), mainFnl)

  // Write README
  const readme = `# ${name}

A Fennel Fantasy VM cartridge.

## Develop

\`\`\`bash
# Run locally
fennel-vm run src/main.fnl

# Compile
fennel-vm compile src/main.fnl

# Publish
fennel-vm publish src/main.fnl
\`\`\`

## Controls

- Arrow keys / WASD: Move
- Z / A button: Action
- X / B button: Action

## Specs

- Resolution: ${res.width}x${res.height}
- Colors: 256 max
- Audio: 8 channels
- Memory: 128KB
`
  fs.writeFileSync(path.join(projectDir, 'README.md'), readme)

  console.log(`✅ Created cartridge project: ${projectDir}`)
  console.log(`   Resolution: ${res.width}x${res.height} (${res.mode})`)
  console.log(`   Edit src/main.fnl to start building!`)
}

async function cmdCompile(args: string[]): Promise<void> {
  const file = args[0] ?? 'src/main.fnl'
  const fs = await import('node:fs')

  if (!fs.existsSync(file)) {
    console.error(`File not found: ${file}`)
    process.exit(1)
  }

  const source = fs.readFileSync(file, 'utf-8')
  const result = compiler.compile(source, file)

  if (result.ok) {
    const outFile = file.replace('.fnl', '.lua')
    fs.writeFileSync(outFile, result.luaBytecode)
    console.log(`✅ Compiled: ${file} → ${outFile}`)
    if (result.warnings.length > 0) {
      for (const w of result.warnings) console.warn(`   ⚠️  ${w}`)
    }
  } else {
    console.error(`❌ Compilation failed:`)
    console.error(`   ${result.error}`)
    if (result.line > 0) console.error(`   at line ${result.line}, column ${result.column}`)
    process.exit(1)
  }
}

async function cmdRun(args: string[]): Promise<void> {
  const file = args[0] ?? 'src/main.fnl'
  const fs = await import('node:fs')

  if (!fs.existsSync(file)) {
    console.error(`File not found: ${file}`)
    process.exit(1)
  }

  const source = fs.readFileSync(file, 'utf-8')
  const result = compiler.compile(source, file)

  if (!result.ok) {
    console.error(`❌ Compilation failed: ${result.error}`)
    process.exit(1)
  }

  console.log(`🎮 Running: ${file}`)
  console.log(`   Lua bytecode size: ${result.luaBytecode.length} bytes`)
  console.log(`   (VM execution would happen here — needs a runtime environment)`)
  console.log(`   Use 'fennel-vm player' for the web-based player.`)
}

async function cmdPublish(args: string[]): Promise<void> {
  const file = args[0] ?? 'src/main.fnl'
  const fs = await import('node:fs')

  if (!fs.existsSync(file)) {
    console.error(`File not found: ${file}`)
    process.exit(1)
  }

  console.log(`📤 Publishing: ${file}`)
  console.log(`   (Requires authentication — use the web dashboard or API)`)
  console.log(`   API endpoint: POST /api/cartridges/{id}/publish`)
}

async function cmdList(args: string[]): Promise<void> {
  console.log(`📋 Your cartridges:`)
  console.log(`   (Requires authentication — use the web dashboard or API)`)
  console.log(`   API endpoint: GET /api/cartridges`)
}

async function cmdServe(args: string[]): Promise<void> {
  const portArg = args.findIndex(a => a === '--port')
  const portVal = portArg >= 0 ? args[portArg + 1] : undefined
  const port = portVal ? parseInt(portVal) : 3000

  console.log(`🚀 Starting Fennel Fantasy VM API server...`)
  console.log(`   Port: ${port}`)
  console.log(`   Health: http://localhost:${port}/health`)

  const server = createServer(api)
  server.start()
}

async function cmdPlayer(args: string[]): Promise<void> {
  const cartridgeId = args[0]
  if (!cartridgeId) {
    console.error('Usage: fennel-vm player <cartridge-id>')
    process.exit(1)
  }

  console.log(`🎮 Launching player for cartridge: ${cartridgeId}`)
  console.log(`   URL: https://play.fennelvm.com/${cartridgeId}`)
  console.log(`   (Web player — open in browser)`)
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Entry Point
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

main().catch(err => {
  console.error('Fatal error:', err)
  process.exit(1)
})
