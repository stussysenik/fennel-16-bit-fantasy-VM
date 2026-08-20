# 🎮 Fennel Fantasy VM

> A 16-bit SNES fantasy console ecosystem powered by Fennel (Lisp).
> Build, publish, and distribute playable experiences.

## The Pitch

**For B2B:** Create branded playable ads, product demos, and interactive marketing experiences in minutes. Embed anywhere. Track everything.

**For makers:** Write games in Fennel (a beautiful Lisp), target SNES hardware constraints, share as a single cartridge file.

**Like levelsio:** Single binary. Zero config. Strong opinions. Instant feedback.

## Specs (SNES)

| Feature | Spec |
|---------|------|
| Resolution | 256×224 (standard) / 512×448 (hires) |
| Colors | 256 palette (15-bit BGR, 32,768 possible) |
| Sprites | 128 max, 8×8 or 16×16, 4-bit indexed |
| Audio | 8 channels, 16-bit PCM, up to 32kHz |
| Memory | 128KB RAM, 64KB VRAM |
| Cart size | 2MB max |
| Language | Fennel → Lua bytecode |

## Quick Start

```bash
# Create a new cartridge project
fennel-vm new my-game

# Develop (edit src/main.fnl)
cd my-game
fennel-vm run src/main.fnl

# Compile to Lua
fennel-vm compile src/main.fnl

# Publish to the platform
fennel-vm publish src/main.fnl

# Start the API server
fennel-vm serve --port 3000
```

## Architecture

```
┌─────────────────────────────────────────────────┐
│                  Cartridge (.fennelcart)         │
│  ┌──────────┬──────────┬───────────┬──────────┐ │
│  │ Fennel   │ Sprites  │ Audio     │ Map      │ │
│  │ Source   │ (4-bit)  │ (16-bit)  │ (tiles)  │ │
│  └────┬─────┴──────────┴───────────┴──────────┘ │
│       │ compile                                  │
│       ▼                                          │
│  ┌──────────┐                                    │
│  │ Lua      │                                    │
│  │ Bytecode │                                    │
│  └────┬─────┘                                    │
└───────┼─────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────┐
│              SNES Virtual Machine                │
│  ┌──────────┬──────────┬───────────┬──────────┐ │
│  │ Display  │ Audio    │ Input     │ Memory   │ │
│  │ Renderer │ Engine   │ Handler   │ (128KB)  │ │
│  └──────────┴──────────┴───────────┴──────────┘ │
└─────────────────────────────────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────┐
│            Web Player / API Server               │
│  ┌──────────┬──────────┬──────────────────────┐ │
│  │ Embed    │ Ad       │ Direct               │ │
│  │ (iframe) │ Network  │ Link                 │ │
│  └──────────┴──────────┴──────────────────────┘ │
└─────────────────────────────────────────────────┘
```

## The SNES API (Fennel Standard Library)

Every cartridge has access to the `snes` module:

```fennel
;; Display
(snes.cls 0)                    ; clear screen
(snes.pset 100 100 7)          ; set pixel
(snes.circfill 128 112 32 12)  ; draw filled circle
(snes.print "HELLO" 10 10 7)   ; draw text

;; Sprites
(snes.spr 0 50 50)             ; draw sprite 0 at (50,50)

;; Input
(snes.btn 0)                   ; is button 0 held?
(snes.btnp 1)                  ; was button 1 just pressed?

;; Audio
(snes.sfx 0 0)                 ; play SFX 0 on channel 0
(snes.music 1)                 ; play music track 1

;; Memory
(snes.peek 0x0400)             ; read byte
(snes.poke 0x0400 42)          ; write byte

;; Map
(snes.map 0 0 0 0 32 18)       ; draw map region

;; Camera
(snes.camera 10 0)             ; shift viewport
```

## Cartridge Lifecycle

```
draft ──► testing ──► published ──► archived
  ▲                         │
  └─────────────────────────┘
       (create new draft from published)
```

- **Draft:** Mutable, editable, local-only
- **Published:** Immutable, versioned, live with analytics
- **Archived:** Retired, historical analytics preserved

## Organization Plans

| Feature | Free | Pro | Enterprise |
|---------|------|-----|------------|
| Cartridges | 3 | 50 | ∞ |
| Storage | 10MB | 100MB | 1GB |
| Hide source | ❌ | ✅ | ✅ |
| Collaborators | 1 | 10 | ∞ |
| Custom domain | ❌ | ✅ | ✅ |
| Analytics retention | 7 days | 90 days | 365 days |

## API Endpoints

```
POST   /api/cartridges              Create a new cartridge
PUT    /api/cartridges/:id          Update a draft
POST   /api/cartridges/:id/compile  Compile Fennel → Lua
POST   /api/cartridges/:id/publish  Publish a draft
DELETE /api/cartridges/:id/publish  Unpublish (back to draft)
GET    /api/cartridges/:id/analytics Get analytics
GET    /health                      Health check
```

## Project Structure

```
fennel-16-bit-fantasy-VM/
├── src/
│   ├── types/index.ts        # Domain types, branded IDs, SNES constants
│   ├── vm/
│   │   ├── runtime.ts        # VM, Display, AudioEngine
│   │   └── snes-lib.fnl      # Fennel standard library (SNES API)
│   ├── compiler/fennel.ts    # Fennel → Lua compiler
│   ├── api/server.ts         # REST API server
│   ├── player/player.ts      # Web player (canvas + audio)
│   └── cli/index.ts          # CLI tool
├── tests/                    # Test suite
├── docs/adr/                 # Architecture Decision Records
├── examples/
│   └── bouncer/              # Example cartridge
├── CONTEXT.md                # Domain glossary
├── package.json
└── tsconfig.json
```

## Development

```bash
# Install dependencies
bun install

# Type check
bun run typecheck

# Run tests
bun test

# Start dev server
bun run dev
```

## Why Fennel?

Fennel is a Lisp that compiles to Lua. It gives us:
- **Macros** — define domain-specific abstractions (defbutton, defscene)
- **Immutability by default** — prevents accidental state mutation
- **Pattern matching** — clean state machine encoding
- **Minimal syntax** — less boilerplate than Lua
- **First-class Lua interop** — drop down to Lua when needed

## Why SNES?

The SNES has a well-defined spec that retro developers already know. The constraints (256×224, 256 colors, 8 channels) are generous enough for real creative work but tight enough to force creativity. Unlike PICO-8's custom spec, SNES carries cultural weight — "SNES-quality" immediately sets expectations.

## License

MIT
