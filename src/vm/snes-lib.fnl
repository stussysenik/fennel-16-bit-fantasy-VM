;; =============================================================================
;; Fennel Fantasy VM — Standard Library
;; The SNES hardware API available to all cartridges
;; =============================================================================
;;
;; This module is automatically available in every cartridge as `snes`.
;; It provides access to the SNES hardware: display, audio, input, memory.
;;
;; Usage:
;;   (snes.pset 10 10 7)        ; set pixel at (10,10) to color 7
;;   (snes.cls 0)               ; clear screen to color 0
;;   (snes.btn 0)                ; check if button 0 is pressed
;;   (snes.sfx 0 0)              ; play sound effect 0 on channel 0
;;
;; =============================================================================

;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
;; Display API — 256x224 (standard) or 512x448 (hires)
;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

(fn pset [x y color]
  "Set a single pixel at (x, y) to palette color index."
  (let [vm (rawget _G :__vm)]
    (vm.writeByte 0x0000 (+ 0x0000 (// y 256) (%% y 256)) color)))

(fn pget [x y]
  "Get the palette color index at (x, y)."
  0)  ; placeholder — real impl reads from VRAM

(fn cls [color]
  "Clear the entire screen to the given palette color index (default: 0)."
  (let [vm (rawget _G :__vm)]
    (var addr 0x0000)
    (for [_ 0 (* 256 224)]
      (vm.writeByte addr color)
      (set addr (+ addr 1)))))

;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
;; Sprite API — 128 sprites max, 8x8 or 16x16
;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

(fn spr [n x y]
  "Draw sprite number n at position (x, y).
   Sprites are 4-bit indexed (16 colors per sprite).
   Color 0 is transparent."
  (let [vm (rawget _G :__vm)]
    ;; Write to OAM (Object Attribute Memory)
    (let [oam-addr (+ 0x0100 (* n 4))]
      (vm.writeByte oam-addr x)
      (vm.writeByte (+ oam-addr 1) y)
      ;; Sprite data lookup would happen here
      )))

(fn sspr [sx sy sw sh dx dy]
  "Draw a sub-rectangle of the sprite sheet.
   Source: (sx, sy, sw, sh) → Destination: (dx, dy)"
  (var y 0)
  (while (< y sh)
    (var x 0)
    (while (< x sw)
      (let [color (pget (+ sx x) (+ sy y))]
        (if (not (= color 0))
            (pset (+ dx x) (+ dy y) color)))
      (set x (+ x 1)))
    (set y (+ y 1))))

;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
;; Drawing API — Lines, rectangles, circles
;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

(fn line [x0 y0 x1 y1 color]
  "Draw a line from (x0, y0) to (x1, y1) using Bresenham's algorithm."
  (var dx (math.abs (- x1 x0)))
  (var dy (- (math.abs (- y1 y0))))
  (var sx (if (< x0 x1) 1 -1))
  (var sy (if (< y0 y1) 1 -1))
  (var err (+ dx dy))
  (var x x0)
  (var y y0)
  (while true
    (pset x y color)
    (if (and (= x x1) (= y y1)) (break))
    (var e2 (* 2 err))
    (if (>= e2 dy)
        (do (set err (+ err dy))
            (set x (+ x sx))))
    (if (<= e2 dx)
        (do (set err (+ err dx))
            (set y (+ y sy)))))

(fn rect [x y w h color]
  "Draw a rectangle outline at (x, y) with width w and height h."
  (line x y (+ x w) y color)
  (line (+ x w) y (+ x w) (+ y h) color)
  (line (+ x w) (+ y h) x (+ y h) color)
  (line x (+ y h) x y color))

(fn rectfill [x y w h color]
  "Draw a filled rectangle at (x, y) with width w and height h."
  (var iy 0)
  (while (< iy h)
    (var ix 0)
    (while (< ix w)
      (pset (+ x ix) (+ y iy) color)
      (set ix (+ ix 1)))
    (set iy (+ iy 1))))

(fn circ [x y r color]
  "Draw a circle outline centered at (x, y) with radius r."
  (var cx 0)
  (var cy r)
  (var d (- 1 r))
  (while (<= cy cx)
    (pset (+ x cx) (+ y cy) color)
    (pset (- x cx) (+ y cy) color)
    (pset (+ x cx) (- y cy) color)
    (pset (- x cx) (- y cy) color)
    (pset (+ x cy) (+ y cx) color)
    (pset (- x cy) (+ y cx) color)
    (pset (+ x cy) (- y cx) color)
    (pset (- x cy) (- y cx) color)
    (if (< d 0)
        (set d (+ d (* 2 cx) 3))
        (do (set d (+ d (* 2 (- cx cy)) 5))
            (set cy (- cy 1))))
    (set cx (+ cx 1))))

(fn circfill [x y r color]
  "Draw a filled circle centered at (x, y) with radius r."
  (var cx 0)
  (var cy r)
  (var d (- 1 r))
  (while (<= cy cx)
    (line (- x cx) (+ y cy) (+ x cx) (+ y cy) color)
    (line (- x cx) (- y cy) (+ x cx) (- y cy) color)
    (line (- x cy) (+ y cx) (+ x cy) (+ y cx) color)
    (line (- x cy) (- y cx) (+ x cy) (- y cx) color)
    (if (< d 0)
        (set d (+ d (* 2 cx) 3))
        (do (set d (+ d (* 2 (- cx cy)) 5))
            (set cy (- cy 1))))
    (set cx (+ cx 1))))

;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
;; Text API — Built-in 8x8 bitmap font
;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

(fn print [text x y color]
  "Draw text at (x, y) using the built-in 8x8 font.
   Each character is 8x8 pixels."
  (var cx x)
  (var cy y)
  (each [c (ipairs (icollect [i 1 (length text)] (string.sub text i i)))]
    ;; Draw character at (cx, cy) — simplified
    (rectfill cx cy 8 8 color)
    (set cx (+ cx 8))))

(fn cursor [x y]
  "Set the text cursor position."
  (rawset _G :__cursor-x x)
  (rawset _G :__cursor-y y))

(fn color [c]
  "Set the default drawing color."
  (rawset _G :__draw-color c))

;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
;; Input API — SNES controller mapping
;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
;;
;; Button indices:
;;   0 = Up      4 = Y        8 = L
;;   1 = Down    5 = A        9 = R
;;   2 = Left    6 = B
;;   3 = Right   7 = X
;;   10 = Start
;;   11 = Select
;;
;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

(fn btn [n]
  "Check if button n is currently held down. Returns true/false."
  (let [vm (rawget _G :__vm)]
    (not (= 0 (vm.readByte (+ 0x0200 n))))))

(fn btnp [n]
  "Check if button n was just pressed this frame (edge-triggered)."
  (let [vm (rawget _G :__vm)]
    (and (not (= 0 (vm.readByte (+ 0x0200 n))))
         (= 0 (vm.readByte (+ 0x0210 n))))))

(fn keydownp [key]
  "Check if a specific keyboard key is held (for debugging on desktop)."
  false)

;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
;; Audio API — 8 channels, 16-bit PCM @ up to 32kHz
;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

(fn sfx [n channel]
  "Play sound effect number n on channel (0-7).
   Sound effects are defined in the cartridge's audio bank."
  (let [vm (rawget _G :__vm)]
    (vm.writeByte (+ 0x0300 channel) n)))

(fn music [n]
  "Start playing music track number n.
   Music is defined in the cartridge's audio bank."
  (let [vm (rawget _G :__vm)]
    (vm.writeByte 0x0310 n)))

(fn stopmusic []
  "Stop all music playback."
  (let [vm (rawget _G :__vm)]
    (vm.writeByte 0x0310 0xFF)))

(fn musicvol [vol]
  "Set music volume (0-255)."
  (let [vm (rawget _G :__vm)]
    (vm.writeByte 0x0311 vol)))

(fn sfxvol [vol]
  "Set sound effects volume (0-255)."
  (let [vm (rawget _G :__vm)]
    (vm.writeByte 0x0312 vol)))

;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
;; Memory API — Direct memory access (128KB address space)
;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

(fn peek [addr]
  "Read a single byte from memory address (0x0000-0xFFFF)."
  (let [vm (rawget _G :__vm)]
    (vm.readByte addr)))

(fn poke [addr val]
  "Write a single byte to memory address."
  (let [vm (rawget _G :__vm)]
    (vm.writeByte addr (math.floor (val + 0.5)))))

(fn peek2 [addr]
  "Read a 16-bit word from memory (little-endian)."
  (let [vm (rawget _G :__vm)]
    (+ (vm.readByte addr)
       (bit.lshift (vm.readByte (+ addr 1)) 8))))

(fn poke2 [addr val]
  "Write a 16-bit word to memory (little-endian)."
  (let [vm (rawget _G :__vm)]
    (vm.writeByte addr (math.floor (val % 256)))
    (vm.writeByte (+ addr 1) (math.floor (val / 256))))

(fn memcpy [dst src len]
  "Copy len bytes from src to dst."
  (let [vm (rawget _G :__vm)]
    (for [i 0 (- len 1)]
      (vm.writeByte (+ dst i) (vm.readByte (+ src i))))))

(fn memset [addr val len]
  "Fill len bytes starting at addr with val."
  (let [vm (rawget _G :__vm)]
    (for [i 0 (- len 1)]
      (vm.writeByte (+ addr i) val))))

;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
;; Map API — Tile-based background layer
;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

(fn map [cellx celly sx sy w h]
  "Draw a portion of the tile map to the screen.
   cellx, celly: starting cell in the map
   sx, sy: screen position to draw at
   w, h: width and height in cells"
  (var ty 0)
  (while (< ty h)
    (var tx 0)
    (while (< tx w)
      (let [cell-idx (+ (* (+ celly ty) 128) (+ cellx tx))]
        (spr (peek (+ 0x0400 cell-idx)) (+ sx (* tx 16)) (+ sy (* ty 16))))
      (set tx (+ tx 1)))
    (set ty (+ ty 1))))

;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
;; Palette API — Color management
;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

(fn pal [c0 c1]
  "Remap color c0 to c1 in the palette (for palette swapping effects)."
  (let [vm (rawget _G :__vm)]
    (vm.writeByte (+ 0x0500 c0) c1)))

(fn palt [c transparent]
  "Set whether color c is transparent (for sprites).
   When true, color c is not drawn."
  (let [vm (rawget _G :__vm)]
    (vm.writeByte (+ 0x0510 c) (if transparent 1 0))))

(fn palette-reset []
  "Reset all palette remappings to identity."
  (let [vm (rawget _G :__vm)]
    (for [i 0 255]
      (vm.writeByte (+ 0x0500 i) i))))

;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
;; Camera API — Viewport offset
;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

(fn camera [x y]
  "Set the camera offset. All drawing is shifted by (x, y).
   Use (snes.camera 0 0) to reset."
  (let [vm (rawget _G :__vm)]
    (vm.writeByte 0x0600 (math.floor (x % 256)))
    (vm.writeByte 0x0601 (math.floor (x / 256)))
    (vm.writeByte 0x0602 (math.floor (y % 256)))
    (vm.writeByte 0x0603 (math.floor (y / 256)))))

;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
;; System API
;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

(fn time []
  "Get the time in seconds since the cartridge started."
  (/ (rawget _G :__frame-count) 60))

(fn frame []
  "Get the current frame number (increments at 60fps)."
  (rawget _G :__frame-count))

(fn rnd [max]
  "Generate a random number between 0 and max."
  (math.random (or max 1)))

(fn srand [seed]
  "Set the random seed for reproducible randomness."
  (math.randomseed (or seed 0)))

(fn exit []
  "Exit the cartridge (return to menu)."
  (rawset _G :__running false))

(fn stat [n]
  "Get system statistics. n=0: FPS, n=1: memory used, n=2: frame time."
  (case n
    0 60  ; target FPS
    1 0   ; memory used (placeholder)
    2 16  ; frame time in ms (placeholder)
    0))

;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
;; Export the SNES API table
;; ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

{
  :pset pset
  :pget pget
  :cls cls
  :spr spr
  :sspr sspr
  :line line
  :rect rect
  :rectfill rectfill
  :circ circ
  :circfill circfill
  :print print
  :cursor cursor
  :color color
  :btn btn
  :btnp btnp
  :keydownp keydownp
  :sfx sfx
  :music music
  :stopmusic stopmusic
  :musicvol musicvol
  :sfxvol sfxvol
  :peek peek
  :poke poke
  :peek2 peek2
  :poke2 poke2
  :memcpy memcpy
  :memset memset
  :map map
  :pal pal
  :palt palt
  :palette-reset palette-reset
  :camera camera
  :time time
  :frame frame
  :rnd rnd
  :srand srand
  :exit exit
  :stat stat
}
