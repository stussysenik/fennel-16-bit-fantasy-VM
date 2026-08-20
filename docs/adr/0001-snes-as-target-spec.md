# SNES as the Fantasy VM Target

We chose the Super Nintendo (SNES) as our fantasy VM spec to differentiate from PICO-8 (custom 8-bit-ish) and TIC-80 (custom). The SNES has a well-defined, well-loved hardware spec that retro developers already understand. The 16-bit constraint set (256×224, 256 colors, 8 audio channels, 128KB RAM) gives enough headroom for real games while keeping the creative constraints sharp. Fennel (a Lisp compiling to Lua) replaces raw Lua as the authoring language because its macro system and immutable-by-default philosophy align with making domain invariants explicit.
