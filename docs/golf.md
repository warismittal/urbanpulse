# Golf: Waris Golf Links

Code: `lib/city3d/golf3d.ts` (course and ball), `lib/city3d/ride.ts` (playing, cart, swing),
`components/city3d/RideUI.tsx` (`GolfPad`), `lib/city3d/avatar3d.ts` (swing poses).

## Where it is

The course is its own platform off the west coast, beside the forest. It is owned by `NewTown`
(`district3d.ts`) so it shares New Town's collision index and update loop.

```ts
LINKS = {
  x0: -402, x1: -252, z0: -146, z1: -60,   // fenced platform (150 × 86 m)
  gate: { x: -313, z: -60 },               // main gate (north), end of the causeway
  east: { z: -80 },                        // wicket gate + footbridge to the forest
  road: { z: -27.5, x0: -244 },            // causeway starts at the end of Forest Road
}
```

- **Causeway:** an L shape, 12 m wide (road plus footpaths), with railings and lamps. It runs
  west along `z = -27.5` from the island edge, then south to the main gate.
- **Footbridge:** 15.5 m, from the forest edge (x ≈ -237) to the east gate.
- **Fence:** 2.2 m chain-link (posts every 2.5 m, three rails), with gaps at the two gates.
  - Each run also adds an invisible `golf_fence` collider box, so you can't walk or drive
    through.
  - Low balls rebound off it (see below).

## The holes

| Hole | Par | Tee | Cup | Hazards |
|---|---|---|---|---|
| 1 | 3 | (-320, -70) | (-375, -82) | two bunkers |
| 2 | 3 | (-384, -98) | (-354, -133) | pond in front, one bunker |
| 3 | 4 | (-338, -136) | (-266, -105) | two bunkers |

`surfaceAt(x, z)` classifies any point as `green`, `fringe`, `fairway`, `rough`, `bunker`,
`water` or `out`.

## Ball physics

- **Fixed-step simulation** at 120 Hz. Each frame runs up to 30 steps (a quarter second), so
  shots play in real time even at low frame rates.
- **Flight:** gravity plus quadratic drag (`DRAG = 0.0024`) on the ball's speed **relative to
  the air**. `wind` is set per hole by `newWind()` (calm 15 % of the time, otherwise 1–6 m/s from
  any direction) and acts ×1.6 at ball height, so a headwind knocks a shot down and a crosswind
  drifts it. `predict()` and `simulate()` use the same drag, so the aim guide and Assist see it.
- **Landing:** each surface has its own bounce restitution and friction (`BOUNCE`). Bunkers
  plug, and water is a penalty.
- **Roll:** constant deceleration per surface (`DECEL`, in m/s²):

  | Surface | green | fringe | fairway | rough | bunker |
  |---|---|---|---|---|---|
  | `DECEL` | 0.65 | 2.0 | 2.1 | 4.6 | 9 |

- **Cup:** the ball drops when it arrives slowly enough. Faster putts lip out once.
- **Fence:** below 2.25 m, a ball crossing the boundary bounces back at 35 % speed. Above it, the
  ball goes out of bounds.
- **Penalties:** out of bounds or the pond costs one stroke, and you drop where it went in or play
  again.

**Clubs** (`CLUBS`):

| Club | Speed (m/s at full power) | Loft |
|---|---|---|
| Driver | 42 | 12° |
| 7-iron | 23 | 25° |
| Wedge | 16.5 | 46° |
| Putter | 5.2 | rolls |

`predict()` traces the carry for the aiming guide. `simulate()` plays a whole shot out: flight,
bounces, roll, the cup, the pond and the fence. It runs on a copy of the ball in a "dry" mode
with no sounds, notes, strokes or penalties.

## Assist

- `bestShot(yaw, club)` scores powers from 1/24 to 24/24 by where `simulate()` finishes:
  - distance to the cup, or 0 if the ball is holed;
  - +60 m if the shot ends in a penalty.
- It then refines around the best power with a golden-section search.
- `autoPower()` caches the result per ball position, aim and club.
- `suggestClub()` tries wedge → iron → driver (skipping clubs that can't get there) and keeps
  the club whose best shot finishes nearest the pin. It always uses the putter on or round the
  green.
- `aimForWind(club)` starts at the pin, plays the shot out, and aims off by the angle it misses by
  (up to four passes, keeping the best). Putts and calm holes aim straight.
- An auto shot adds ±4 % random error, so assisted rounds vary.
- In tests Assist usually finishes well under par.

## The swing

`Ride.golfStartSwing(aim, power, club, back)` runs the swing:

1. **Auto backswing** (Assist only): 0.7 s.
2. **Downswing:** 0.14 s. The ball is struck at the end of it (`GolfLinks.hit`).
3. **Follow-through** and hold, then the club is put away.

A manual swing skips step 1. While you hold Space, the avatar's `golfB` (0 at address, 1 at the
top) follows the power meter.

The poses `address → top → impact → finish` live in `GOLF` in `avatar3d.ts`. The arm angles were
solved so that both hands meet on the grip.

## The cart

The cart is a loaner car registered by the ride controller (`CART_SPEC`), parked by the
clubhouse.

- `golfCallCart()` moves it beside you.
- `golfRideCart()` calls it, takes it and starts the autopilot.
- `golfCartToBall()` starts the autopilot when you're already in the cart.

- `golfCartTo(target)` drives to a stop from `GolfLinks.spots()` (`tee1..3`, `green1..3`,
  `clubhouse`, `gate`, `bridge`) or to any `{ x, z }` on the course (the minimap). On foot, the
  cart is called and you get in first.
- `setCartSpeed("relaxed" | "normal" | "fast")` scales top speed ×0.6 / ×1 / ×1.3 while the
  autopilot drives.
- `toggleCartCine()` switches the chase camera for a slow orbit at bumper height.
- Caddie Meera (an `Avatar` in the seated `drive` pose) rides in the passenger seat. The headlights glow
  with `night`.

**Route planning** (`GolfLinks.route(a, b)`): the pond, every bunker and every green are circles
with a margin. Hazards that contain the start or the destination are ignored. Eight waypoints are
placed round each remaining hazard, and Dijkstra finds the shortest path whose segments clear
them all. Routes between every pair of stops have been checked to stay off the hazards.
`showRoute()` draws the path as a dashed line with a spinning beacon at the end.

**Autopilot** (`cartAutoStep`):
- Follows the waypoints (each counts as reached within 3.2 m), then the destination.
- Steers with `steer = clamp(-err × 2.2)`, slows when turning sharply, and brakes inside 9 m.
- To the ball: within 3.4 m it stops, gets you out and lines up the shot. Anywhere else it stops
  within 2.2 m and leaves you in the cart.
- Any steering, pedal or Space input hands control back to you.
- If the cart is stuck for 2.5 s, or the drive takes more than 60 s, it stops.

## Shot read-outs and the flyover

- `GolfLinks.stats` holds the last finished shot: club, power, carry (to the first bounce), total,
  lie and distance left. The golf pad shows it.
- `Ride.golfFlyover()` (**O**) runs a 7 s eased camera move from behind the tee to the green.
- `Ride.golfMap` feeds the SVG minimap (`CourseMap` in `RideUI.tsx`): holes, ball, cart, you,
  friends on the course, the destination and a wind arrow.

## Friends on the course

While you're on the course, your network state carries `ball: [x, y, z]` and
`golf: "hole N · S shots"`. Remote players draw a ball with a pink marker and show the score on
their name tag. Invites with `&at=golf` teleport the joiner to the first tee.

## Adding or changing a hole

1. Edit `HOLES` (tee, green centre and radius, cup, fairway half-width, bunkers, ponds). Keep
   everything inside `LINKS` with 4 m or more from the fence.
2. The course mesh, flags, tee markers and trees are built from `HOLES`; trees avoid the playing
   surfaces automatically.
3. Check `surfaceAt` on the tee and green, and that the hole is playable with Assist. The headless
   golf test plays every hole with Assist and with manual shots.
