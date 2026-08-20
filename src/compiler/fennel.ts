// =============================================================================
// Fennel Compiler — Fennel source → Lua bytecode
// Bridges the Lisp world to the SNES VM runtime
// =============================================================================

import type { CompileResult } from '../types/index.ts'

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Fennel → Lua Compilation
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/**
 * Compiles Fennel source code to Lua.
 * In production, this calls the Fennel compiler (a Lua/LuaJIT process).
 * For now, we define the interface and a simple transpilation shim.
 */
export class FennelCompiler {
  private readonly compilerPath: string
  private readonly sandboxEnabled: boolean

  constructor(compilerPath: string = 'fennel', sandboxEnabled: boolean = true) {
    this.compilerPath = compilerPath
    this.sandboxEnabled = sandboxEnabled
  }

  /**
   * Compile Fennel source to Lua bytecode.
   * Returns the compiled Lua code or a structured error.
   */
  public compile(source: string, filename: string = 'cartridge.fnl'): CompileResult {
    // Validate source size
    const sourceBytes = new TextEncoder().encode(source).length
    if (sourceBytes > 65536) {
      return {
        ok: false,
        error: `Source too large: ${sourceBytes} bytes (max 65536)`,
        line: 0,
        column: 0,
      }
    }

    // Empty check
    if (source.trim().length === 0) {
      return {
        ok: false,
        error: 'Empty Fennel source',
        line: 0,
        column: 0,
      }
    }

    try {
      // In production: spawn fennel process, pipe source, capture output
      // const result = await this.spawnCompiler(source, filename)
      const luaCode = this.transpile(source)
      return {
        ok: true,
        luaBytecode: luaCode,
        warnings: [],
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      // Try to extract line/column from error message
      const lineMatch = message.match(/line (\d+)/i)
      const colMatch = message.match(/col(?:umn)? (\d+)/i)
      return {
        ok: false,
        error: message,
        line: lineMatch?.[1] ? parseInt(lineMatch[1]) : 0,
        column: colMatch?.[1] ? parseInt(colMatch[1]) : 0,
      }
    }
  }

  /**
   * Simple Fennel → Lua transpilation shim.
   * Handles common Fennel idioms. Production uses the real Fennel compiler.
   */
  private transpile(source: string): string {
    let lua = source

    // Replace Fennel idioms with Lua equivalents
    // This is a simplified shim — real impl uses the Fennel compiler binary

    // (fn name [args] body) → function name(args) body end
    lua = lua.replace(/\(fn\s+(\w+)\s+\[([^\]]*)\]\s+([^)]*)\)/g, 'function $1($2) $3 end')

    // (let [var val] body) → local var = val; body
    lua = lua.replace(/\(let\s+\[(\w+)\s+([^\]]*)\]\s+([^)]*)\)/g, 'local $1 = $2; $3')

    // (set var val) → var = val
    lua = lua.replace(/\(set\s+(\w+)\s+([^)]*)\)/g, '$1 = $2')

    // (if cond then else) → if cond then ... else ... end
    lua = lua.replace(/\(if\s+(\S+)\s+(\S+)\s*(\S*)\)/g, 'if $1 then return $2 else return $3 end')

    // (.. a b) → a .. b (string concat)
    lua = lua.replace(/\(\.\.\s+([^)]*)\)/g, '$1')

    // (tset tbl key val) → tbl.key = val or tbl[key] = val
    lua = lua.replace(/\(tset\s+(\w+)\s+(\w+)\s+([^)]*)\)/g, '$1.$2 = $3')

    // (for [i start stop] body) → for i=start,stop do body end
    lua = lua.replace(/\(for\s+\[(\w+)\s+(\d+)\s+(\d+)\]\s+([^)]*)\)/g, 'for $1=$2,$3 do $4 end')

    // (each [k v tbl] body) — simplified pairs iteration
    lua = lua.replace(/\(each\s+\[(\w+)\s+(\w+)\s+(\w+)\]\s+([^)]*)\)/g, 'for $1,$2 in pairs($3) do $4 end')

    // (do body) → body (just unwrap)
    lua = lua.replace(/\(do\s+([^)]*)\)/g, '$1')

    // (local name val) → local name = val
    lua = lua.replace(/\(local\s+(\w+)\s+([^)]*)\)/g, 'local $1 = $2')

    // (require mod) → require("mod")
    lua = lua.replace(/\(require\s+(\w+)\)/g, 'require("$1")')

    // (print ...) → print(...)
    lua = lua.replace(/\(print\s+([^)]*)\)/g, 'print($1)')

    // (tostring x) → tostring(x)
    lua = lua.replace(/\(tostring\s+([^)]*)\)/g, 'tostring($1)')

    // (tonumber x) → tonumber(x)
    lua = lua.replace(/\(tonumber\s+([^)]*)\)/g, 'tonumber($1)')

    return lua
  }

  /**
   * Validate Fennel source for common errors before compilation.
   */
  public validate(source: string): { valid: boolean; errors: string[] } {
    const errors: string[] = []

    // Check balanced parentheses
    let depth = 0
    for (let i = 0; i < source.length; i++) {
      if (source[i] === '(') depth++
      if (source[i] === ')') depth--
      if (depth < 0) {
        errors.push(`Unmatched closing parenthesis at position ${i}`)
        break
      }
    }
    if (depth > 0) {
      errors.push(`${depth} unclosed parentheses`)
    }

    // Check balanced brackets
    let bracketDepth = 0
    for (let i = 0; i < source.length; i++) {
      if (source[i] === '[') bracketDepth++
      if (source[i] === ']') bracketDepth--
      if (bracketDepth < 0) {
        errors.push(`Unmatched closing bracket at position ${i}`)
        break
      }
    }
    if (bracketDepth > 0) {
      errors.push(`${bracketDepth} unclosed brackets`)
    }

    // Check for common mistakes
    if (source.includes('(def ')) {
      errors.push('Use (set ...) instead of (def ...) in Fennel')
    }

    return { valid: errors.length === 0, errors }
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Lua Sandbox — Restrict what compiled Lua can do
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

/**
 * Creates a sandboxed Lua environment for cartridge execution.
 * Removes access to: io, os, debug, package, require, dofile, loadfile
 * Provides: SNES hardware API, math, string, table, coroutine
 */
export function createSandbox(): Record<string, unknown> {
  return {
    // Core safe libraries
    math: Math,
    string: String,
    table: {},
    coroutine: {},
    pairs: (obj: any) => Object.entries(obj ?? {}),
    ipairs: (arr: any) => (Array.isArray(arr) ? arr.map((v, i) => [i + 1, v]) : []),
    tostring: (x: unknown) => String(x),
    tonumber: (x: unknown) => Number(x),
    type: (x: unknown) => typeof x,
    select: (index: number | string, ...args: unknown[]) =>
      index === '#' ? args.length : args.slice(typeof index === 'number' ? index - 1 : 0),
    pcall: (fn: (...args: unknown[]) => unknown, ...args: unknown[]) => {
      try {
        return [true, fn(...args)]
      } catch (e) {
        return [false, e]
      }
    },
    xpcall: (
      fn: (...args: unknown[]) => unknown,
      errHandler: (err: unknown) => unknown,
      ...args: unknown[]
    ) => {
      try {
        return [true, fn(...args)]
      } catch (e) {
        return [false, errHandler(e)]
      }
    },
    error: (msg: unknown) => {
      throw new Error(String(msg))
    },
    assert: (val: unknown, msg: string = 'assertion failed!') => {
      if (!val) throw new Error(msg)
      return val
    },

    // SNES hardware API (provided by VM)
    snes: {
      // Display
      pset: (_x: number, _y: number, _color: number) => { /* VM call */ },
      pget: (_x: number, _y: number): number => 0,
      cls: (_color: number) => { /* VM call */ },
      spr: (_n: number, _x: number, _y: number) => { /* VM call */ },
      print: (_text: string, _x: number, _y: number, _color: number) => { /* VM call */ },
      line: (_x0: number, _y0: number, _x1: number, _y1: number, _color: number) => { /* VM call */ },
      rect: (_x: number, _y: number, _w: number, _h: number, _color: number) => { /* VM call */ },
      rectfill: (_x: number, _y: number, _w: number, _h: number, _color: number) => { /* VM call */ },
      circ: (_x: number, _y: number, _r: number, _color: number) => { /* VM call */ },
      circfill: (_x: number, _y: number, _r: number, _color: number) => { /* VM call */ },

      // Audio
      sfx: (_n: number, _channel: number) => { /* VM call */ },
      music: (_n: number) => { /* VM call */ },
      stopmusic: () => { /* VM call */ },

      // Input
      btn: (_n: number): boolean => false,
      btnp: (_n: number): boolean => false,

      // Memory
      peek: (_addr: number): number => 0,
      poke: (_addr: number, _val: number) => { /* VM call */ },
      memcpy: (_dst: number, _src: number, _len: number) => { /* VM call */ },

      // Map
      map: (_cellx: number, _celly: number, _sx: number, _sy: number, _w: number, _h: number) => { /* VM call */ },

      // Camera
      camera: (_x: number, _y: number) => { /* VM call */ },

      // Palette
      pal: (_c0: number, _c1: number) => { /* VM call */ },
      palt: (_c: number, _transparent: boolean) => { /* VM call */ },
    },

    // Cartridge metadata
    _cart: {
      id: '',
      title: '',
      version: '0.0.0',
    },
  }
}
