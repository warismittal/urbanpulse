# Games, reading, the phone and deliveries

**Live demo:** https://urbanpulse-snowy.vercel.app

## Waris Game Zone (`lib/city3d/arcade3d.ts`)

A neon arcade on a pier (`GAMEZONE`, x 292…336, z −264…−220) joined to New Town's south
promenade by a bridge at x 314 (the promenade rail has a gap there).

- The hall: walls with a glass front and a door, a glossy floor with a glowing grid (`gz_pavement_floor`,
  walkable), pink and cyan neon strips, the sign, an LED wall, a snack bar, a claw machine and air hockey.
- Screens are canvas textures redrawn about ten times a second while the camera is within 70 m.
- `stations`: six racing seats (`kind: "racing"`) and four chess stools (`kind: "chess"`) with
  position, facing and floor height. `stationNear(x, z)` returns a free one (regulars take some).

In walk mode the ride's `scanSpots()` offers *E to play*; `sitAt()` seats you (pose `racing` or
`chess`) and opens the overlay. Closing the overlay (or **Esc**) stands you up.

## Chess (`lib/games/chess.ts`, `components/city3d/games/ChessGame.tsx`)

- Board of 64 squares, `"PNBRQK"` / `"pnbrqk"`; `newGame`, `legalMoves`, `makeMove`, `status`
  (checkmate, stalemate, fifty-move rule, insufficient material), `san` for the move list.
- Move generation is verified by perft: 20 / 400 / 8 902 / 197 281 from the start, 48 / 2 039 / 97 862
  for "Kiwipete", 14 / 191 / 2 812 / 43 238 for position 3.
- `bestMove(pos, level)`: alpha-beta negamax with quiescence on captures, MVV-LVA ordering and
  piece-square tables; level 1 (a shallow look with some randomness), 2 and 3 (deeper); exact
  ties are picked at random so games vary.

## Pulse Racer (`components/city3d/games/Racer.tsx`)

A segment-road pseudo-3D racer on a canvas: curves and hills, rumble strips, lane lines, trees,
lamps and signs, traffic cars to overtake (bumping slows you), nitro, three laps, the best time in
`localStorage` (`urbanpulse:racer-best`). Keyboard and touch pads; the game captures keys so you
don't walk off while racing.

## Reading (`lib/city3d/books.ts`, `components/city3d/BookReader.tsx`)

- `BOOKS`: two books written for UrbanPulse and openings of public-domain classics.
- The library (`library3d.ts`) exposes `seats` (reading chairs; NPC readers mark theirs taken),
  `shelves` and a `desks` spot. E at a chair: pose `readbook` with a book prop; at the stacks: `readstand`.
- The reader paginates by text size, shows two pages on wide screens, keeps a bookmark per book
  (`urbanpulse:bookmark:<id>`), and has a night page.

## The phone (`components/city3d/PhoneUI.tsx`)

`Ride.togglePhone()` (**P**) puts a phone in your right hand (`Avatar.prop("phone")`) and sets
`Avatar.arms = "phone"`. Apps: Phone (`startCall` / `endCall`, pose `call`), Messages (friends'
chat via `Friends.say`), Camera (`setSelfie`, `snap` — a JPEG of the next frame via
`CityEngine.capture`), Pulsegram (photos in `urbanpulse:photos`), PulseEats (`orderItem`), Games
(`openOverlay`), Maps (`goTo`), Torch (`setTorch`, a spot light on the phone).

## Deliveries (`lib/city3d/delivery3d.ts`)

`Deliveries` lives in `CityLife`. Six riders loop jobs: a route between two road nodes 250–1 100 m
apart (`Traffic3D.route`), sampled every 4 m in the left lane; at the end they park, walk the box
6 m to a door, and ride on. `order(item, emoji, to, done)` sends one to you: a rider from
140–420 m away to the node nearest you, who parks and walks to `to()`; if the nearest road is more
than 90 m away, a drone flies it in. Riders far from the camera aren't animated.
