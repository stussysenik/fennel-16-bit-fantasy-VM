# Fennel Fantasy VM

A 16-bit SNES console spec expressed as Fennel cartridges and a Bun CLI.

**Reviewed 2026-11-27** · 2026-08-20 → 2026-08-20 · 1 commit

- **What it is** — Fennel-to-Lua compiler, VM runtime, web player and REST API behind one `fennel-vm` binary
- **Focus** — giving makers a cartridge format with SNES limits instead of a custom fantasy spec
- **Learning outcome** — compiling Lisp to Lua and exposing a `snes` standard library to game scripts
- **Innovation** — branded IDs and SNES constants sit in one type module, so CLI and VM share a single vocabulary
- **Build** — one-day build, 1 commit

## Screenshots / evidence

```text
$ bun run src/cli/index.ts version
Fennel Fantasy VM v0.1.0 — SNES Edition
```

## Run

```sh
bun install
bun run typecheck
bun test
bun run dev
```

## Details

- CLI verbs: `new`, `compile`, `run`, `publish`, `list`, `serve`, `player`
- Cartridges move draft → published → archived; published files are immutable and versioned
