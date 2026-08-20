# Fennel Fantasy VM

A 16-bit fantasy console ecosystem where you write cartridges in Fennel (a Lisp), compile to Lua, and run on a virtual SNES. Designed for B2B playable marketing, branded mini-game creation, and retro game development.

## Language

**Cartridge**:
The self-contained unit of a playable experience. Contains Fennel source code, sprites, audio samples, a tile map, and metadata. The only thing a user creates, publishes, and shares.
_Avoid_: game, app, project, experience

**Draft**:
A cartridge that is being edited. Mutable. Not yet live. Can be compiled, tested, and published.
_Avoid_: working copy, WIP, in-progress

**Published Cartridge**:
An immutable, versioned cartridge that is live and distributed. Cannot be edited — to change, create a new draft from it. Has analytics attached.
_Avoid_: released, deployed, shipped

**Archived Cartridge**:
A previously published cartridge that has been retired. Retains its analytics snapshot for historical reporting.
_Avoid_: deleted, deprecated, retired

**Revision**:
A monotonically increasing integer that tracks the version history of a cartridge across its draft→publish→archive lifecycle. Revision 1 is the first publish.
_Avoid_: version (use SemVer for user-facing version strings)

**Fennel**:
The Lisp-like programming language used to write cartridge code. Compiles to Lua bytecode that executes in the VM.
_Avoid_: Lua (the compile target), Lisp (the family)

**SNES**:
The target hardware spec that the fantasy VM emulates. Defines constraints: 256×224 resolution, 256 colors, 8 audio channels, 128KB RAM.
_Avoid_: console, emulator, platform

**Sprite**:
A 4-bit indexed-color image, either 8×8 or 16×16 pixels. Color 0 is transparent. Max 128 sprites per cartridge (hardware limit).
_Avoid_: image, texture, tile (use "tile" for map tiles only)

**Sample**:
A 16-bit PCM audio waveform with a supported sample rate (8000, 11025, 16000, 22050, or 32000 Hz). Loaded into a channel and played back.
_Avoid_: sound, audio clip, sfx (use "sound effect" for the playback concept)

**TileMap**:
A grid of tile indices representing the background layer. Each cell references a sprite/tile by index. Map dimensions up to 1024×1024.
_Avoid_: background, level, scene

**Palette**:
A collection of up to 256 colors in SNES 15-bit BGR format. All sprites and drawing reference palette indices.
_Avoid_: colors, color table

**Organization**:
A team or company that owns cartridges. Has a plan (free/pro/enterprise) that determines limits. Has members with roles.
_Avoid_: team, account, workspace

**Member**:
A user's relationship to an organization, including their role (owner, admin, editor, viewer). A user can be a member of multiple organizations.
_Avoid_: user, collaborator, team member

**Play Session**:
A single instance of a user playing a cartridge. Tracks start time, duration, completion, and conversion. The fundamental unit of analytics.
_Avoid_: session, visit, playthrough

**Playable Experience**:
The B2B-facing term for a published cartridge used in marketing contexts. Emphasizes that it's interactive content, not a passive video or image ad.
_Avoid_: cartridge (internal term), playable ad, mini-game

**Distribution**:
How a published cartridge reaches users: embed (iframe), ad network (programmatic), or direct link. Each mode has different constraints and tracking.
_Avoid_: hosting, serving, publishing

**Visibility**:
Who can access a published cartridge: `public` (discoverable), `unlisted` (link-only), or `private` (org-only).
_Avoid_: access, sharing, scope

**Source Visibility**:
Whether a published cartridge's Fennel source code is visible to others (`open`) or hidden (`compiled-only`). IP protection for commercial creators.
_Avoid_: code visibility, open source

**API**:
The SNES hardware API available to Fennel code via the `snes` namespace: drawing, audio, input, memory, map, palette, camera.
_Avoid_: SDK, library, runtime

**Compile**:
The process of transforming Fennel source code into Lua bytecode. Occurs before publish and during development.
_Avoid_: build, transpile, convert

**VM (Virtual Machine)**:
The runtime that executes Lua bytecode against the SNES hardware abstraction. Manages memory, display, audio, and input.
_Avoid_: emulator, engine, runtime
