;; =============================================================================
;; Bouncer — Example Cartridge
;; A simple demo showing the Fennel Fantasy VM API
;; =============================================================================

;; ── State ──
(var player-x 128)
(var player-y 112)
(var player-dx 2)
(var player-dy 1.5)
(var score 0)
(var frame 0)
(var particles [])

;; ── Init ──
(fn _init []
  (snes.cls 0)
  (math.randomseed 42)
  (print "BOUNCER" 104 20 7)
  (print "Press any key" 88 180 5))

;; ── Update (called every frame at ~60fps) ──
(fn _update []
  (set frame (+ frame 1))

  ;; Move the player
  (set player-x (+ player-x player-dx))
  (set player-y (+ player-y player-dy))

  ;; Bounce off walls
  (when (or (< player-x 16) (> player-x 240))
    (set player-dx (- player-dx))
    (set score (+ score 1))
    (snes.sfx 0 0))

  (when (or (< player-y 16) (> player-y 208))
    (set player-dy (- player-dy))
    (set score (+ score 1))
    (snes.sfx 0 0))

  ;; Spawn particles on bounce
  (when (or (= player-x 16) (= player-x 240)
            (= player-y 16) (= player-y 208))
    (table.insert particles {:x player-x :y player-y :life 30}))

  ;; Update particles
  (each [i p (ipairs particles)]
    (set p.life (- p.life 1)))
  (var i 1)
  (while (<= i (length particles))
    (if (<= (. particles i :life) 0)
        (table.remove particles i)
        (set i (+ i 1))))

  ;; Input: arrow keys change direction
  (when (snes.btnp 0) (set player-dy (- (math.abs player-dy))))  ; up
  (when (snes.btnp 1) (set player-dy (math.abs player-dy)))      ; down
  (when (snes.btnp 2) (set player-dx (- (math.abs player-dx))))  ; left
  (when (snes.btnp 3) (set player-dx (math.abs player-dx)))      ; right

  ;; Start button resets
  (when (snes.btnp 10)
    (set player-x 128)
    (set player-y 112)
    (set player-dx 2)
    (set player-dy 1.5)
    (set score 0)
    (set particles [])))

;; ── Draw (called after _update) ──
(fn _draw []
  ;; Clear to dark blue
  (snes.cls 1)

  ;; Draw border
  (snes.rect 8 8 240 208 5)

  ;; Draw particles (trail)
  (each [p (ipairs particles)]
    (let [color (math.max 2 (- 15 (// (- 30 p.life) 3)))]
      (snes.pset p.x p.y color)))

  ;; Draw player (bouncing ball)
  (snes.circfill player-x player-y 8 12)
  (snes.circfill (- player-x 2) (- player-y 2) 3 15)

  ;; Draw score
  (snes.print (.. "SCORE: " (tostring score)) 12 12 7)

  ;; Draw frame counter
  (snes.print (.. "FRAME: " (tostring frame)) 180 12 6))

;; ── Register callbacks with the VM ──
(set _G._init _init)
(set _G._update _update)
(set _G._draw _draw)
