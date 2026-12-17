# Architecture

UrbanPulse is a single Next.js app with no backend. Pages are client components. The 3D city is
plain three.js driven from React, and every "server" concern (accounts, complaints, queries,
alerts) is a small store over `localStorage`.

## Layout

```
app/
  layout.tsx            Providers (theme, auth, city store, toasts) + Navbar + ClientGate
  page.tsx              3D city: <CityView> + panels + <RideLayer>
  overview/ traffic/ emergency/ surveillance/ environment/ citizen/ queries/
  auth/login/           Sign-in and registration
components/
  layout/               navbar, command palette (Ctrl/⌘ K), SOS, client-gate (route guard)
  city3d/CityView.tsx   creates the engine and layers; exposes them through useCity3D()
  city3d/RideUI.tsx     the ride HUD: modes, wardrobe, golf pad, friends, player profile
  ui/, common/          design-system primitives (Button, Field, Select, Tabs, Chip, Panel…)
lib/
  city3d/               the 3D world (see below)
  sim/                  2D simulations behind the dashboards
  store/                city-store.tsx (alerts, complaints), queries.ts
  auth/                 auth-context.tsx (accounts, session), roles.ts (who opens what)
```

## Access control

- `lib/auth/auth-context.tsx` keeps registered users and the current session in `localStorage`.
- `lib/auth/roles.ts` maps each role to the areas it may open (`canOpen(role, path)`). A path with
  no area (such as `/queries`) is open to every signed-in role.
- `components/layout/client-gate.tsx` sends signed-out visitors to `/auth/login` and blocks pages
  the role can't open.
- The navbar shows only the links the role can open.

## The 3D city

`CityView` creates everything once, in order, and tears it down on unmount:

```
CityEngine(canvas)            scene, GLB city models (Draco), sky, water, lights, post FX
  ├─ Traffic3D(engine)        agents on the road graph (IDM, junction reservations, signals)
  ├─ ScenarioDirector         emergencies in 3D (fire, flood, gas plume, quake…)
  ├─ SensorLayer              CCTV poles, air-quality pillars
  ├─ CityLife(engine,traffic) everything that lives in the world:
  │     NewTown (district3d)  New Town, palace (home3d), museum (museum3d), police (police3d),
  │                           GolfLinks (golf3d), the GrandLibrary (library3d) and the
  │                           RidingMeadow (meadow3d) with its horses (horse3d), and the
  │                           Waris Game Zone (arcade3d)
  │     Deliveries (delivery3d) PulseEats scooter riders and your orders
  │     steam train, airliner, fair, boats, birds, scenery
  └─ LiveOps                  live operations overlays
Ride(engine, traffic, life)   created by RideLayer when you start riding
```

### The frame loop

`CityEngine` owns one `requestAnimationFrame` loop. Each frame it updates the clock and
day/night palette, then calls every callback in `engine.onFrame` with `(dt, t)`, then renders
through the `postprocessing` composer.

Layers subscribe in their constructors and unsubscribe in `dispose()`. Examples: traffic agents,
`CityLife` (which updates New Town, and New Town updates the golf course and the library), the ride controller
and the friends network tick.

### Materials and shaders (`shaders.ts`)

City materials are patched at load time with `onBeforeCompile`:
- **Foliage:** every tree gets its own deep-green shade with a faint warm top light, plus wind sway.
  Any mesh whose material is named `leaf` (or a city tree material) gets this.
- **Facades:** a slight block-to-block colour drift.
- **Windows:** lit at night, room by room; by day mirror-like glass, each pane a slightly
  different flatness so reflections break up like a curtain wall.
- **Leather:** `patchLeather` adds grain, creases and a bump (tack, boots, jackets).
- **Water:** the river and sea surface.

### Collision and ground (`ride.ts → GroundIndex`)

Walking and driving query a spatial grid built from the city meshes. Triangles are classified by
material name:

| Kind | Matches (examples) | Meaning |
|---|---|---|
| Ground | `grass`, `asphalt`, `pavement`, `sand`, `bridge`… | Walkable and drivable floor |
| Water | `water` | Swimmable / boats |
| Skip | `tree`, `forest`, `leaf`, glass… | Ignored |
| Solid | everything else | Walls (blocks) and floors you can step onto |

Vehicles and horses test their **whole outline**, not just the nose: eight points round the
body (front corners and centre, both sides, rear corners and centre) against buildings, walls and
drops (`wallPoints`; horses use the walker test, `horsePoints`), and the body as a rectangle against
every traffic vehicle (`trafficHit`, separating-axis test). The move is taken in steps of at most
0.4 m (0.3 m on a horse) so nothing thin is skipped; a blocked step stops the vehicle there (the turn
is kept only if the body still fits) and bounces it back. Something already touching (you spawned
against a wall) can ease out slowly but never go further in.

When you add geometry, name its material so it lands in the right kind. For example, golf
lawns are `golf_grass` and the causeway is `golf_asphalt`. Invisible collider meshes such as
`golf_fence` make walls without drawing anything.

### The ride controller (`ride.ts`)

One `Ride` instance handles every mode (`walk | car | bike | plane | boat | train`): input,
physics, cameras, entering vehicles, the wardrobe, golf and the friends link. React reads its
state through getters (`hud`, `golfInfo`, `golfCartInfo`, `pick`…) and re-renders when it calls
`onChange`.

Taking over vehicles lives in `takeover.ts` (profiles, the drivable copy, beacons, the target
marker) and in `Ride.scanTakeovers()` / `Ride.takeCar()`. See [vehicles.md](vehicles.md).

## The dashboards

Each module page runs a simulation from `lib/sim/` (traffic, forecast, vision, emergency,
surveillance, environment) on a `runtime.ts` clock, and renders charts and maps with plain SVG
and canvas. Alerts and complaints come from `CityStoreProvider` (`lib/store/city-store.tsx`).

## Data and persistence

| Store | Where | Notes |
|---|---|---|
| Accounts and session | `lib/auth/auth-context.tsx` | `urbanpulse_users`, `urbanpulse_session` |
| Alerts and complaints | `lib/store/city-store.tsx` | `urbanpulse_state_v1` |
| Queries | `lib/store/queries.ts` | `urbanpulse_queries`; live across tabs through the `storage` event |
| Ride settings | `ride.ts`, `RideUI.tsx` | wardrobe, car, pet, golf best, Assist, player profile |

All are browser-local by design. To make the app multi-user, replace these modules with API
calls. The UI only talks to their exported functions and hooks. See
[queries.md](queries.md#connecting-a-real-api) for a worked example.

## Multiplayer

Friends rooms are peer-to-peer over WebRTC (PeerJS loaded at runtime). See
[multiplayer.md](multiplayer.md).

## Landmarks at a glance

| Landmark | Module | Highlights |
|---|---|---|
| Palace home | `home3d.ts` | Rooms, staff routines, helipad, CCTV; home gym with a power rack, cable crossover, rower, bike, punching bag, kettlebells and a HIIT screen |
| Museum | `museum3d.ts` | Dinosaur Hall (T. rex, Stegosaurus, Ankylosaurus, Pteranodons in flight, a Maiasaura nest); Royal Treasury (crown, tiara, necklace, regalia and the rotating Star of New Town diamond) |
| Grand Library | `library3d.ts` | `LIBRARY` platform south of New Town: fountain drop-off, portico, copper dome; inside, a three-tier book rotunda with an oculus, radial reading desks, a spiral stair and east/west stacks |
| Police station | `police3d.ts` | Walk-in ground floor: front desk, CCTV control room, briefing room, lock-up; K9 officer; rooftop searchlight; a patrol helicopter that takes off, circles New Town and lands |
| Golf links | `golf3d.ts` | See [golf.md](golf.md) |
| Wear and weather | `wear3d.ts` | `Potholes` (decals from the traffic edges; `POTHOLES` feeds the ride's jolt), `FallingLeaves` (instanced leaves spawned from foliage meshes near the camera), `weatherMetals` (patches every metal with `patchMetal` from `shaders.ts`: rust on iron and steel, glints on everything) |
| Birds | `world3d.ts` (`Birds`) | One instanced mesh; per-bird colours and flap rate as instance attributes; wings flap or glide in the vertex shader |
| Speedboat | `boat3d.ts` | Lofted hull, cockpit, helm, rails, outboard with a spinning `prop` |
| Riding meadow | `meadow3d.ts` | `MEADOW` platform south of the golf gate: instanced wind-blown grass near the camera, flowers, bridle path, arena with jumps, stable; spawns and steers the horses (graze, rest, walk). See [horses.md](horses.md) |
| Horses | `horse3d.ts` | Sculpted, skinned horse (`Horse`), coats, hair strands, tack, gaits and rearing. See [horses.md](horses.md) |
| Game Zone | `arcade3d.ts` | `GAMEZONE` pier and bridge off the south promenade; neon hall, LED wall and cabinet screens (canvas textures redrawn ~10×/s when near); `stations` (racing seats, chess tables) for the ride; regular players |
| Deliveries | `delivery3d.ts` | `Deliveries` (in `CityLife`): scooter riders that are real traffic (`Traffic3D.addGuest`: signals, give-way, car-following), parking at the kerb and walking orders to doors; `order()` for your phone orders (rider to the nearest road then on foot, or a drone off the network) |
| Strand hair & drapes | `hair3d.ts` | `buildWaves` (her waist-length waves + face-framing lengths, his collar-length waves), `buildDupatta` (sheer stole over both shoulders), skinned to the body skeleton, swayed in the vertex shader |
| Books & games | `books.ts`, `lib/games/chess.ts`, `components/city3d/{BookReader,PhoneUI}.tsx`, `components/city3d/games/{ChessGame,Racer3D}.tsx`, `lib/games/{racetrack,racer3d,pulsegp}.ts`, `arcadelive.ts` | The reading shelf; a complete chess engine (perft-verified move generation, alpha-beta search); the phone; Pulse GP (3D racer with AI rivals); live chess and racing on the Game Zone's screens |
| Mirrors | `mirror3d.ts` | `Mirror`: a planar reflection (reflected camera, oblique near plane) rendered at ~85 % of the screen's resolution only when you're close and in front, one mirror pass at a time; silvered tint, grazing-angle falloff, faint smudges; in the palace wardrobe and gym |

The library and the golf course are owned by `NewTown`, so their solid meshes join New Town's
collision index. Open overhead shapes (the dome, the coffered ceiling) are kept out of it, since
an odd number of faces overhead counts as "indoors".
