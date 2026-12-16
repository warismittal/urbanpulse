# Games, reading, the phone and deliveries

**Live demo:** https://urbanpulse-snowy.vercel.app

## Waris Game Zone (`lib/city3d/arcade3d.ts`)

A neon arcade on a pier (`GAMEZONE`, x 292…336, z −264…−220) joined to New Town's south
promenade by a bridge at x 314 (the promenade rail has a gap there).

- The hall: walls with a glass front and a door, a glossy floor with a glowing grid (`gz_pavement_floor`,
  walkable), pink and cyan neon strips, the sign, an LED wall (light show / live race leaderboard /
  live chess, 8 s each), a snack bar, a claw machine with a moving claw and prizes, and air hockey
  with a puck in play.
- Racing cabinets carry a PULSE GP marquee; cabinets 2 and 5 (regulars) show the live onboard
  view of Kabir's and Zoya's cars, the rest an attract screen. Chess table 4 shows Dev and Ira's game.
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

## Pulse GP (`lib/games/{racetrack,racer3d,pulsegp}.ts`, `components/city3d/games/Racer3D.tsx`)

A real-time 3D circuit racer with its own `WebGLRenderer` on the overlay's canvas. While any
overlay is open the city sets `engine.suspended` and stops updating and drawing.

- **`RaceTrack`** (`racetrack.ts`, pure maths): a closed centripetal Catmull-Rom through 25 control
  points (x, z, height), sampled every ~1.14 m (1 200 samples, 1 364 m). Per sample: position,
  tangent, left normal, smoothed signed curvature (+ = left), the racing line (offset towards the
  inside of corners) and `vmax`, the speed a driver with 16 m/s² of grip can carry, with braking
  zones worked backwards (13 m/s²). `nearest(x, z, hint)` gives distance along the lap, lateral
  offset and height; `at(s, lat)`, `heading(s)`, `slope(s)`, `wrap(ds)`.
- **Scenery** (`buildWorld`): a hilly ground mesh that comes down to meet the track; the road ribbon
  (canvas asphalt texture with painted edges); kerbs where |curvature| > 1/110; armco at ±13 m;
  chequered line, grid boxes and the light gantry; a grandstand with an instanced crowd that
  bounces; billboards on the straights; 340 instanced trees kept clear of the track; distant
  mountains; a shader sky with the sun, also baked (PMREM) into the environment map the paint
  reflects. One shadow-casting sun whose shadow box follows your car.
- **Your car**: world-space velocity split into forward and sideways parts each step. A bicycle
  model turns the car, capped by grip (20 m/s² on tarmac, 8 on grass, 30 with the handbrake, which
  also kicks the tail out); sideways velocity decays at 9/s on tarmac (3.2 on grass, 1.5 with the
  handbrake) — the slide is what's left. Throttle curve to 72 m/s (88 with nitro), brakes, reverse,
  coasting drag, grass drag. Barriers: push back and reflect the outward velocity. Nitro drains at
  0.3/s and refills at 0.04/s (+0.12/s while sliding on tarmac, +0.15 for an overtake).
- **Rivals** (`RIVALS` in `pulsegp.ts`): driven along the track in (distance, lateral) coordinates.
  Target speed = `vmax` ahead × skill (Easy 0.84–0.90, Normal 0.91–0.97, Hard 0.97–1.03) × a rubber
  band (up to +7 % when you're more than 40 m ahead, −8 % when they're 150 m clear), capped at 70 m/s.
  Lateral target = racing line + a personal offset; a slower car ahead triggers a pass to the side
  nearer the line for 2–3 s, or following if there's no room. Contacts with you are resolved in
  track coordinates (side-by-side push, nose-to-tail bump); rivals keep apart from each other.
- **Race**: grid 7.5 m apart behind the line (you start 3rd on Easy, 4th on Normal, 6th on Hard),
  five lights a second apart, then out after a random 0.4–1.3 s. Race distance is continuous
  across laps; a lap counts as it crosses a multiple of the lap length. Positions: finishers by
  time, then by distance. Results after you finish (others' times estimated from their pace).
- **Record** in `localStorage` (`urbanpulse:pulsegp`): best lap, wins, races — shown in the menu,
  the results and the Game Zone's LED wall.
- **Sound** (`RaceAudio`): sawtooth + square engine through a low-pass, pitch from a six-gear rpm
  model; the nearest rival's engine panned by its position on screen; looped noise for tyre squeal
  (from the slide), wind (speed²) and nitro; crash thumps; start beeps.
- **UI** (`Racer3D.tsx`): menu (Race / Time trial, difficulty, your record), HUD (position, lap,
  lap / best / total time, speed and gear, nitro, standings, map, lights, banners, WRONG WAY),
  pause and results. Keys: arrows/WASD, Space, Shift, C, R, P, M; touch pads on small screens.

## Live play in the Game Zone (`lib/city3d/arcadelive.ts`)

- `LiveChess`: table 4's game. A quick player (no search, so no stutter): mate in one if there is
  one, else the best capture, promotions, checks, castling, and in the first moves central pawns
  and developing knights and bishops. A move every 2.2–4.8 s; the result shows for 7 s, then a new
  game. `draw()` renders the actual position with the last move highlighted (table top and LED wall).
- `LiveRace`: six cars (`RIVALS` + Tara) on a 600-sample `RaceTrack`, each with its own pace and a
  little variation, following and occasionally slipstreaming past. Three laps, then 8 s and a new
  race. `drawOnboard()` is the onboard screen (the road shifts with the real curvature ahead),
  `drawBoard()` the LED wall's leaderboard and map, plus your record.
- Both update only while the camera is within 70 m of the hall.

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
`CityEngine.capture`), Pulsegram (photos in `urbanpulse:photos`; clips — see below), PulseEats (`orderItem`), Games
(`openOverlay`), Maps (`goTo`), Torch (`setTorch`, a spot light on the phone).

## Deliveries (`lib/city3d/delivery3d.ts`)

`Deliveries` lives in `CityLife`. Four riders loop jobs: a route between two road nodes 250–1 100 m
apart. On the road each rider **is traffic**: `Traffic3D.addGuest(from, to, spec, onArrive)` puts a
scooter-sized vehicle (1.9 × 0.8 m, 40 km/h) in a free gap on the first road, and the traffic AI
drives it like everyone else — left lane, Intelligent Driver Model car-following, red lights,
give-way and junction conflicts, "don't block the box" — along its own route (boxed in for 12 s, it
finds another way to the same place). Guests aren't drawn, counted, towed, rerouted to the map
edge or taken over by the player; `Deliveries` sits the scooter and rider on the car's pose. At the
end of the route `onArrive` fires: the rider pulls in to the kerb (on the left), walks the box 6 m
to a door, and rides on. Held up (not by a red) for 40 s out of sight, a rider starts again
elsewhere. `order(item, emoji, to, done)` sends one to you: a free rider from 140–420 m away to
the junction nearest you, who parks and walks to `to()` (held up for a minute, they park where they
are and walk); if the nearest road is more than 90 m away, a drone flies it in. Riders far from
the camera aren't animated.

## Clips and Reels (`lib/city3d/clips.ts`)

`Ride.startClip()` / `stopClip()` drive `clipRecorder`: a hook on `CityEngine.afterRender` crops
every drawn frame to 9:16 onto a 540 × 960 canvas, `canvas.captureStream(30)` plus the music
(`getMusic().captureTrack()`, a `MediaStreamAudioDestinationNode` on the music's gain) feed a
`MediaRecorder` (MP4/H.264 where supported, else WebM), 3 Mb/s, stopped at 15 s. The clip (blob,
duration, a thumbnail from the 8th frame, caption, posted, likes, liked) goes to IndexedDB
(`urbanpulse-clips`, newest 20 kept) via `clipStore`. The phone (`PhoneUI`) shows a REC pill while
filming, a preview to caption / post / save / delete, the clips in the gallery, and Pulsegram's
Feed and Reels tabs; the music ducks (`duck(…, "reels")`) while Reels play with sound.

## Home gym workouts (`avatar3d.ts`, `home3d.ts`, `ride.ts`)

`Workout` states — `pushup`, `bench`, `muscleup`, `squat`, `curl` — are repeating moves with a
period each (`WORKOUT_PERIOD`); `Avatar.rep` gives the phase `u`, the `depth` (0 top → 1 bottom)
and completed `reps` since `trigger()`. Poses were checked by rendering each phase; the squat's
bar hold was found by a search over arm angles. `Home.actSpots` has a spot per exercise at the gym
kit (`lie: "prone"` for push-ups, `true` for the bench, `prop: "barbell" | "dumbbells"`).
`Ride.homeAction(workout)` puts you there (gym look on), and each frame `workoutStep` pitches the
body for push-ups (a 23° → 5° plank pivoting on the toes), lifts it for muscle-ups
(`Avatar.muscleLift(u)`, up to 1.27 m), places the barbell between the hands, and counts reps for
the HUD (`workoutReps`, `WorkoutPanel`). Friends see lying and hanging moves as a flex.

