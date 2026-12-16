# Horses and the riding meadow

**Live demo:** https://urbanpulse-snowy.vercel.app

## Where

The **Waris Riding Meadow** (`meadow3d.ts`, `MEADOW`) is a raised platform south of the golf
course (x −400…−274, z −262…−152), reached by a bridge through a gate in the course's south
fence (`MEADOW.gate`). It holds:

- grass fields (`meadow_grass`): instanced 5-blade clumps planted in 12 m chunks and drawn only
  within ~56 m of the camera, with a wind shader (`uGT`, `uGust`), plus daisies, buttercups and
  clover;
- a dirt bridle path loop, a sand arena with rails and two striped jumps;
- a white perimeter fence (with colliders), the stable ("Waris Riding Club") with stalls, hay, a
  trough and a tie rail, shade trees and lanterns.

Mesh names start with `meadow_`; grass, earth and sand count as ground in `GroundIndex`.

## The horses (`horse3d.ts`)

| Name | Coat | Notes |
|---|---|---|
| Toofan | bay | tied at the stable rail |
| Rani | chestnut | deep red, long thick wavy mane and tail, a star; tied at the rail |
| Kaala | black | |
| Chandni | grey | dappled, long mane |
| Badal | paint | tobiano patches, white face and socks, two-tone mane |

- **Body:** one SDF sculpt (`sculptHorse`) — barrel, chest, quarters, a tilted-ellipsoid neck, a
  head scaled about the poll, legs with knees, hocks, fetlocks and flat-bottomed hooves —
  meshed with surface nets (~26k vertices), skinned to a rig (`BONES`: body, neck1–2, head,
  tail1–3 and three bones per leg) and cached in `GEO` (about half a second, once).
- **Coat:** vertex colours per coat (`COATS`): darker topline, points, muzzle, blaze or star,
  socks, dapples or paint patches; a coat shader adds directional sheen.
- **Hair:** mane, forelock and tail are tapered ribbon strands (`strands()`), skinned to the
  neck, head and tail bones. Long manes get more, longer, wavier strands. A shader (`uHair`)
  streams them with speed and sways them in the breeze.
- **Tack** (`addTack`): bridle (noseband, browband, crownpiece, cheek pieces, throatlatch), bit
  rings, reins (instanced segments laid out between the bit and the rider's hands each frame),
  saddle with knee rolls, quilted pad, girth, stirrup leathers and steel stirrups. Leather uses
  `patchLeather`.

### Gaits

`Horse.update(dt, { speed, turn, rear, graze, jump })` picks the gait from speed:

| Gait | Speed (m/s) |
|---|---|
| stand | < 0.15 |
| walk | < 2.6 |
| trot | < 5.2 |
| canter | < 9.5 |
| gallop | above |

Each gait has its own footfall timing (four-beat walk, diagonal trot, three-beat canter,
four-beat gallop), leg flexion, body bob and pitch, and head-and-neck nod. Grazing lowers the
neck; rearing (about 2.6 s) pivots the body up on the hind legs at the hips.

### Jumping

`jump: true` above 2.2 m/s starts a jump lasting 0.85–1.1 s (shorter when faster), with a height
of 0.7–1.4 m (`0.55 + 0.065 × speed`). `jumpPose()` interpolates key poses over the jump —
approach, gather (hocks under, head down), take-off (forehand up, knees tucked), over the top
(bascule, neck stretched), descent (forelegs reaching), landing on the forelegs with the hinds
tucked — and blends them over the gait. `jumpLift` is the parabola the root rises by while
airborne (26–78 % of the jump); `jumping`, `jumpPhase`.

### Sound hooks

`onStep(front, hard)` fires as each hoof lands (stance begins), with how hard (walk 0.45 … gallop 1);
`onStride()` once a stride at the canter and gallop; `onLand()` as the horse lands from a jump.
The ride wires these to `HorseSound` (`horsesound.ts`): Web Audio, synthesised — hoofbeats shaped
by the ground (`grass`, `dirt` on the bridle path, `sand` in the arena, `hard` off the meadow),
breaths, tack jingle and leather creak, wind with speed, snort, whinny (a formant-filtered
sawtooth with a quickening tremolo) and the landing.

### Meadow AI

`RidingMeadow.update` steers riderless horses between `graze`, `rest` and `walk` to spots in the
meadow (never while someone rides them).

## Riding (`ride.ts`)

- On foot within 2.6 m of a horse: **E** mounts (`mount`): mode `"horse"`, the horse's root
  becomes the ride object and your figure sits on `horse.seat` in the `ride` pose.
- `rideHorse(dt)`: **W/S** step a target pace (held until changed), **Shift** gallops (up to
  13 m/s), **A/D** steer (tighter at low speed), **Space** jumps above 2.4 m/s and rears below
(**J** always jumps). During a jump the probe ahead looks at the jump's height: only something
taller (or a wall, or water) stops the horse, and the ground under it is read with a small step so
the poles it clears don't count as floor. A probe a horse-length ahead
  stops it at walls, steps and deep water; the ground follows `GroundIndex.walk`.
- **E** dismounts at a walk (`dismount`), to the left; the horse returns to the meadow.
- Camera (`horseCamera`): third person by default on mounting — a three-quarter view from behind
  the left shoulder framing the rider, pulling back with pace, drag to orbit, scroll / pinch /
  +− to zoom (`horseZoom`); **C/V** cycles to a cinematic circling shot (`view: "window"`) and
  first person from the saddle. Your previous view comes back when you get off.
- Friends: the state carries `mode: "horse"` and `veh: <coat>`; remotes build a `Horse` and seat
  the rider.

## Adding a horse

1. Add a coat to `COATS` (and the `Coat` type) if it's new.
2. Add `[coat, name, x, z, yaw]` to the `plan` in `RidingMeadow`.
3. If it should live outside the meadow, give it its own AI spot list.
