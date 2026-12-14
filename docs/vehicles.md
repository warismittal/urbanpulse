# Vehicles: taking over anything on the road

Code: `lib/city3d/takeover.ts` (profiles, drivable copies, beacons, the marker),
`lib/city3d/ride.ts` (`scanTakeovers`, `takeCar`, `parkCurrent`, `toggleSiren`, cameras),
`lib/city3d/traffic3d.ts` (pulling over for your siren), `lib/city3d/net.ts` (friends see it),
`components/city3d/RideUI.tsx` (Take over / Next / Siren buttons).

## What can be taken over

| Source | Which | Notes |
|---|---|---|
| Traffic | Every fleet type: hatch, sedan, SUV, EV, sports, coupé, estate, jeep, taxi, pickup, the four branded vans, school van, **city bus**, **delivery scooter**, patrol car | The car leaves the simulation (`Traffic3D.take`) and you keep its speed |
| Emergency units | Ambulance, fire engine, police car **parked at a scene** (`unit.done` with `userData.parked`) | Units still on a call can't be taken, so incidents always get their response |
| Parked by you | Anything you took over and got out of, and the golf cart | Up to six are kept (the golf cart always stays) |

## Finding a target (`Ride.scanTakeovers`)

Runs every frame on foot and while driving.

- **On foot:** a stationary vehicle within 3.6 m (measured to its side), or a moving one within
  6.5 m, so you can jump into a car rolling past.
- **Driving (swap on the move):** a vehicle beside you rather than ahead (within 3.5 m along your
  heading and 5.2 m to the side) whose speed is within 6 m/s of yours. You keep your speed.
- Candidates are sorted nearest first. **Tab** (`cycleTake`) steps through them, and the pick
  sticks while it stays in reach.
- The marker (`takeMarker`) is a ring on the road, scaled to the vehicle's length, and a spinning
  chevron above it: sky blue on foot, amber for a swap.

## Profiles (`takeProfile(type)`)

Every vehicle gets a `TakeProfile`, cached per type:

| Field | Meaning |
|---|---|
| `spec` | Handling and size: `vmax`, `boost`, `accel`, `lock`, `half` (side probes), `nose` (front probe), `r` (gap traffic keeps), `wheelbase`, `sound` (engine pitch) |
| `seat` | Where the driver's avatar root sits in the vehicle |
| `eye` | First-person camera: 1.68 m above the seat, 0.12 m forward (bikes: up over the bars) |
| `wheel` | Steering wheel position, tilt and size (`null` for handlebars) |
| `chase` | Chase camera distance and height (bus 12.5 m / 4.4 m, fire engine 10.5 m / 3.8 m, cars 6.2 m / 2.1 m) |
| `pose` | `drive`, or `bike` for the scooter (leans into turns) |
| `cabin` | Add the furnished car interior (car-sized bodies only) |
| `beacons` | Roof beacon height and position, for vehicles with a siren |
| `exit` | How far to the side you step out |

Sizes come from the fleet table in `vehicles.ts`. Handling comes from `FEEL` (for example, the bus
tops out at 16 m/s with gentle acceleration; a sports car reaches 34 m/s). The bus, school van,
vans, pickup, ambulance, fire engine, SUV and jeep have hand-placed seats so the driver sits in
the cab and looks out of the windscreen.

## Building the drivable copy (`buildDrivable`)

- Uses `buildVehicle(type, { rider: false })`. The scooter is built **without** its baked-in
  delivery rider, so there's only you on it. The friends link uses the same option, which also
  fixes the double rider friends used to see on your bike.
- Paint, lamps and the livery decal are copied over. Vehicles with a siren get two glowing beacons, kept in
  `userData.beacons` (no point light, so taking one over doesn't make every material recompile).

## Taking over (`Ride.takeCar`)

1. If you're already driving, `parkCurrent()` leaves your vehicle where it is: your own car or
   bike goes back to the garage at that spot, and a taken vehicle joins the parked list.
2. The new vehicle gets its cabin (if any) and steering wheel, and your avatar is seated with the
   profile's seat and pose.
3. Speed carries over: the target's speed on foot, your own speed in a swap.
4. Look-around resets and the view is re-applied, so first person starts facing forward.

Getting out steps you out by `exit` metres on the driver's side and leaves the vehicle parked.
**B** (`switchVehicle`) in a taken vehicle parks it and puts you in your own car beside it.

## Sirens

- **L** (`toggleSiren`) on a police car, patrol car, ambulance or fire engine.
- The beacons flash red and blue three times a second, and `EngineSound.siren()` plays a
  two-tone wail (a square wave swept by a slow sine).
- `traffic.player.siren` makes `Traffic3D.updateAside` move cars aside: anything up to 60 m ahead
  and 7 m to either side, travelling your way or crossing, pulls over like it does for a
  dispatched unit. Oncoming traffic carries on.

## Cameras

- **First person:** `eye` from the profile. The head is hidden, as in your own car.
- **Chase:** `chase.back` and `chase.high` from the profile, and the look-at point moves forward
  and up for long, tall vehicles. The camera is still kept above the ground and out of buildings.
- These also fix the golf cart's first-person view, which used to sit at your own car's seat.

## Friends

Your network state carries `veh` (the type you took over) and `siren`. A friend's browser builds
the same vehicle, seats your character in it and flashes its beacons. Unknown types from another
browser are ignored and drawn as a regular car.

## Adding a vehicle type

1. Add it to `VEHICLES` and `buildVehicle` in `vehicles.ts`.
2. Give it a label and icon in `takeover.ts` (`TAKE_LABEL`, `ICON`), its handling in `FEEL`, and,
   if it's not car-shaped, a `case` in `takeProfile` for the seat, wheel and chase camera.
3. Render the seat and eye to check them (a side view with the near half cut away works well),
   and drive it in both views.
