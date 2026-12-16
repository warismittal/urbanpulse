# UrbanPulse — Smart City Command Centre

**Live demo:** https://urbanpulse-snowy.vercel.app

![Next.js 16](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![React 19](https://img.shields.io/badge/React-19-149eca?logo=react)
![three.js r186](https://img.shields.io/badge/three.js-r186-049ef4?logo=three.js)
![Tailwind v4](https://img.shields.io/badge/Tailwind-v4-38bdf8?logo=tailwindcss)
![Deployed on Vercel](https://img.shields.io/badge/deployed-Vercel-000?logo=vercel)

UrbanPulse is a browser-based **digital twin of a smart city**. The home page is a full 3D city
(three.js) with live traffic, emergencies, CCTV, air quality and citizen services on top, and
behind it are analytics dashboards for traffic, emergencies, surveillance, environment and
citizens. You can also **step into the city**: walk, run, drive, fly, sail and ride the train
through it in third or first person.

Everything runs in the browser. There is no backend, and all data is simulated (plausible, not
official).

---

## Contents

- [Features](#features)
- [Controls](#controls)
- [Getting started](#getting-started)
- [Real YOLOv8 on the CCTV feeds (optional)](#real-yolov8-on-the-cctv-feeds-optional)
- [Project structure](#project-structure)
- [Tech stack](#tech-stack)
- [Stakeholder sign-in](#stakeholder-sign-in)
- [Connecting real data](#connecting-real-data)
- [Deploying](#deploying)
- [Documentation](#documentation)

---

## Features

### 3D city (`/`)

**Traffic and vehicles**
- Traffic follows the real road network. Each car uses the Intelligent Driver Model and checks its
  planned path against nearby vehicles, which works like on-board perception.
- Junctions are reserved: right of way, signals, and give-way.
- Ambulances get a green wave.
- An independent audit checks for overlaps twice a second.
- Branded panel vans: **Grabito** (food delivery), **Lofi Coffee**, **VARWIX** (secure
  logistics) and **Ideociety** (society services). Grabito delivery riders on scooters run all
  over the city.

**Emergencies in 3D**
- Building fire, river flood, road accident, gas leak (wind-driven plume), earthquake and evacuation.

**Day and night**
- A 24-hour clock moves the sun, moon and stars.
- At night, windows light up room by room, and lights switch on and off over time so the city
  looks lived-in.
- Street lamps, headlights, the lit museum galleries and a bright palace interior also light the
  night.

**City detail**
- Trees look natural: deep greens in the shade, a muted olive in the light and a faint warm
  yellow where the sun catches the top. Every tree has its own shade, and leaves and flowers sway
  in the wind.
- Building colours drift slightly from block to block.
- Rooftop AC condensers and ventilators, wall-mounted AC units, and balconies with railings and
  pot plants.
- Artistic billboards: New Town Art Week, VARWIX, Lofi Coffee and a clean-air campaign.

**Wear and weather**
- **Falling leaves:** leaves let go of the trees around you, drift and spin on the wind, settle on
  the ground and fade.
- **Potholes:** a few dozen worn patches on the roads (broken edges, gravel, some holding
  rainwater). Your car jolts when a wheel drops into one.
- **Metals weather:** iron and steel rust in patches and streaks (heavier low down) and go matt
  there; brass, gold and bronze stay polished. Every metal has a fine shimmer of glints that move
  as you do.
- **Birds:** pigeons and mynas over the streets, green parakeets, white egrets low over the water,
  and black kites soaring on thermals. Each has a body, head, beak, fanned tail and two-part
  wings that flap or glide.

**Life in the city**
- A heritage steam train with a level crossing, and an airliner on its full circuit.
- A riverside fair, boats, birds, an adventure zone, farms and a camp.

**New Town**
- A planned district with a school, mall, hotel, sports park, nursery and heritage quarter.
- **Museum**, lit from inside at night:
  - **Dinosaur Hall:** a Tyrannosaurus rex, a plated Stegosaurus, a club-tailed Ankylosaurus,
    two flocks of Pteranodons swaying on cables overhead and a Maiasaura egg nest.
  - **Royal Treasury:** a jewelled crown, a tiara, a necklace on a velvet bust, a sceptre, orb and
    rings, and the **Star of New Town** diamond turning under a spotlight in a glass bell.
- **Grand Library** 📚, on its own platform south of New Town: a fountain drop-off, an eight-column
  portico and a copper dome. Inside: a domed rotunda lined with three tiers of books, balconies,
  a spiral stair and an oculus; radial reading desks with green lamps; east and west stacks with
  rolling ladders; readers, librarians and visitors.
- **New Town Police Station**: patrol cars, a jeep, bikes, a sentry box, a boom barrier and
  officers on the beat. Walk in through the front doors to the duty desk, the CCTV control room,
  the briefing room and the lock-up. A K9 officer patrols with his dog, a searchlight sweeps from
  the roof at night, and the **police helicopter** takes off from the roof, patrols over New Town
  and lands again.

### Ride the city (🎮 *Ride the city*)

**Walk or run**
- Orbit camera with zoom: drag to look around, scroll or pinch to zoom.
- First-person "eyes" view: click to mouse-look, with a natural head bob and a wide field of view.
- You can enter buildings and climb stairs.

**Drive**
- Drive your own car: pick the model, paint, rims and wing.

**Take over any vehicle** 🚘
- Walk up to anything on the road and press **E**: hatchbacks to sports cars, taxis, pickups, the
  branded vans, the school van, the **city bus**, a Grabito **delivery scooter**, patrol cars, and
  ambulances, fire engines and police cars parked at an emergency.
- A ring and a bobbing arrow mark the vehicle you'd take. **Tab** picks the next one in reach.
- **Jump in on the move:** catch a car rolling past and you keep its speed.
- **Swap on the move:** drive alongside another vehicle at about the same speed and press **E** to
  hop across (amber marker). Yours is left where it was.
- Every vehicle drives like itself: a bus is slow and wide, a sports car is quick, a scooter leans.
- **Views fitted to each vehicle:** your driver sits in the right seat, first person looks out of
  the right windscreen, and the chase camera pulls back and up for the bus and fire engine.
- **Siren (L)** on police cars, ambulances and fire engines: beacons flash and traffic ahead pulls
  over for you.
- **P** resprays it. **B** leaves it parked and puts you back in your own car beside it.
- Friends see the vehicle you took, with you at the wheel and its beacons flashing.

**Fly**
- A light aircraft with a **real cockpit view**: an instrument panel with live airspeed,
  attitude, altitude, heading, climb and RPM, a yoke that moves with your inputs, and window frames.

**Train**
- Ride the steam train in four views: cab, window seat, **walk the saloon coach aisle** (seats,
  luggage racks, lamps, passengers), and chase.

**Read, play, order** 📖🎮🛵
- **Grand Library:** sit at a free reading desk (E) or browse the stacks and read — page turns,
  text size, a night page, your place kept. Classics (public domain) and two UrbanPulse books.
- **Waris Game Zone** (the pier off New Town's south promenade): sit at a racing cabinet for
  **Pulse GP** — a 3D racer against five rivals on its own circuit — or a digital table for
  **chess** (three computer levels, or two players). The regulars race and play live: watch their
  screens, the chess table and the LED wall.
- **Your phone** (**P** or 📱): calls, messages, a selfie camera, **Pulsegram**, **PulseEats**
  (a rider — or a drone — brings your order to wherever you stand), games, maps, a torch.
- PulseEats riders deliver round the city on orange scooters.

**Ride a horse** 🐴
- The **Waris Riding Meadow** sits beyond the golf course's south gate: grassy fields, a bridle
  path, a sand arena with jumps, and a stable. Five horses live there — **Toofan** (bay),
  **Rani** (red chestnut with a long, wavy mane), **Kaala** (black), **Chandni** (dappled grey)
  and **Badal** (a paint) — grazing, resting and wandering.
- Walk up to one and press **E**. **W/S** step through walk, trot and canter, **Shift** gallops,
  **A/D** steer, **Space** rears, **E** gets off. Each gait has its own footfalls and rhythm; the
  mane and tail stream as you go.
- 🧭 Go to → *Stable*, *Riding meadow* or *Riding arena*.

**Boat, bike and pet**
- A detailed **speedboat**: a deep-V hull with a boot stripe and chrome rub rail, a teak cockpit,
  bucket seats and a bench, a helm with wheel and gauges, a curved windscreen, bow rails, cleats,
  fenders, nav lights and an outboard whose propeller spins.
- A motorbike.
- A pet dog or cat that follows you.

### Play as Waris or as her

Choose the character in 👕 **Wardrobe → Character**:

- **👦 Waris**: an athletic, muscular build (full pecs, a six-pack, obliques and the V at the
  hips, glutes, big shoulders and arms when bare, chest hair, veins, moles), a lean angular face
  with a square jaw, heavy straight brows and light grey-green eyes. Thick hair **swept back**
  (default), natural waves, curls or a quiff; a full groomed beard or **stubble**; an optional
  silver chain and hoop earring. A 💪 flex (key 5).
  - Tops include **open black**, **pinstripe**, **white** and **charcoal linen shirts** (worn
    open to the navel) and a charcoal tee.
- **👧 Her**: a feminine figure — soft shoulders, a small waist, full hips and a natural bust —
  with no muscle bulk, and a refined face (slim nose, full lips with a cupid's bow, high
  cheekbones, long lashes, a resting smile). **Waist-length waves** as real strands that swing
  as she walks (or shoulder-length, or a ponytail), a satin **bow**, optional **curtain bangs**.
  A graceful walk (feet on one line, a sway of the hips) and dresses that flow.
  - **Gowns:** a cream flowing maxi dress, a green renaissance gown and a white floral gown with
    a pink bodice; navy riding breeches with brown riding boots and a white riding shirt.
  - **New looks:** a striped off-the-shoulder sweater with wide-leg jeans, a black dress with a
    cropped leather jacket and knee boots, a white eyelet blouse, a cream knit, and a pink
    floral anarkali with palazzo.
  - **Dresses & frocks:** rose frock with puff sleeves, yellow sundress, polka-dot frock, lilac
    skater dress, white summer dress, red evening dress, mint floral frock and a little black
    dress. Skirts flare and swing with her stride.
  - **Shoes:** ballet flats in blush, black, gold or red, black or tan knee boots, plus all the sneakers.
  - **Accessories:** hoops or pearl **jhumkas**, a bindi, a tortoiseshell claw clip, a fine gold
    necklace and small gold-rimmed sunglasses.
  - Her outfit is saved separately from Waris's.

**📸 Portraits:** press **K** (or 📸) for a close-up of your face, then a bust and a full-figure
shot. Pick an expression — natural, smile, grin, smirk, wink, smoulder, pout or surprised — and
move round with **←/→**. The wardrobe and gym have **real mirrors**.

Both characters walk, run, drive, fly, play golf and emote the same way. They share the same
outfits, and the choice is saved.

### Golf ⛳ (Waris Golf Links)

**The course**
- Three holes (par 3, 3 and 4) on a platform off the west coast, right beside the forest.
- Fenced all round: a 2.2 m chain-link fence on green posts. You can't walk or drive through it,
  and low shots rebound off it.
- **Getting there:**
  - By car or on foot: the causeway from the end of Forest Road to the main gate.
  - From the forest: the footbridge to the east wicket gate.
  - Or use 📍 **Go to → Golf links**.
- Fairways, greens, bunkers, a pond, flags and a clubhouse.

**The golf cart**
- Parked by the clubhouse. Press **E** next to it to drive. Caddie Meera rides along, and the
  headlights come on at night.
- 🛺 **Ride the cart to my ball** (**Y**) brings the cart to you, puts you in it and drives you to
  your ball, where you hop out ready to play. Steer or brake to take over.
- **Choose where it goes** (🧭): any hole's tee or green, the clubhouse, the main gate, the forest
  footbridge, or tap anywhere on the 🗺 course map. **1 2 3** drive to the hole tees.
- It plans a route round the pond, bunkers and greens, shown as a blue dotted line with a beacon.
- **X** sets the pace (🐢 relaxed, 🚶 normal, 🐇 fast). **N** turns on a 🎬 cinematic camera.
- Press **T** (📣 **Call the cart**) to bring it to you anywhere on the course.

**Reading the hole**
- 💨 **Wind** changes every hole and bends the ball's flight. An arrow on the golf pad shows it
  relative to your shot ("into you, left → right").
- 👁 **Hole flyover** (**O**) glides the camera from tee to green.
- After every shot: carry, total distance, the lie and the distance left.
- The 🗺 **course map** shows the holes, your ball, you, the cart and friends on the course.

**Playing a shot**
- **Q** walks you straight to your ball and addresses it.
- **A / D** aim, with a guide that shows where the ball will land.
- **W / S** change club: driver, 7-iron, wedge or putter.
- **Hold Space** to swing. The backswing follows the power meter; let go and the downswing
  strikes the ball at impact, then follows through.
- Each strike has its own sound, and there is a sound for the cup and for the pond.

**Assist (on by default)**
- **Enter** or 🎯 **Auto shot** plays a full swing with the club and power picked for the pin.
  Assist plays each candidate shot out in full (carry, bounces, roll, pond, fence, wind) and picks
  the one that finishes closest to the hole, aiming off for a crosswind.
- A white mark on the power meter shows the power that reaches the pin.
- Turn Assist off on the golf pad to judge the power yourself.

**Accessibility**
- Every action has a big on-screen button as well as a key.
- The golf pad works with a keyboard: hold Space or Enter on the Swing button.
- The score and shot results are announced to screen readers.

**What happens to the ball**
- It flies with gravity and drag, and bounces and rolls differently on green, fairway, rough
  and sand.
- It rebounds off the fence. Over the fence or into the pond is a one-stroke penalty. Putts that
  are too fast lip out.
- The scorecard tracks par and your best round.

**Golf with friends**
- 👥 **Invite a friend** on the golf pad, or ⛳ **Golf invite** in the Friends panel, makes a link
  (`/?join=CODE&at=golf`) that drops your friend on the first tee.
- You see each other's ball (with a pink marker) and score on their name tags.

### Queries 💬

- **Residents** (Citizen accounts): **Queries → New query**.
  - Pick a department, or let it be suggested from your words.
  - Add a subject, details, where, an optional call-back number and a priority.
  - Matching FAQ answers show while you type.
  - Every query gets a reference (`QRY-1234`) and a reply deadline.
  - Follow the conversation under **My queries**: reply, and rate the answer to close it.
- **Officers** see their department's inbox; the Commissioner sees every department.
  - Filter by status, department or search.
  - Answer, mark in progress or close a query; the Commissioner can also forward it to another desk.
  - Overdue queries are flagged.
- The navbar shows a badge for new replies or unread queries. The Citizen app has a
  **Raise a query** button.
- Stored in this browser (like the rest of the demo). To see both sides, sign in as a citizen in
  one tab and an officer in another.

### Your player 👤

- In the city you play under your UrbanPulse account name.
- Tap the name chip next to **Ride the city** to change the name friends see, or who you play as
  (👦 Waris or 👧 Her).
- The player profile is saved on this device. Signing in to UrbanPulse itself is covered under
  [Stakeholder sign-in](#stakeholder-sign-in).

### Ride with friends 👥

**Start a room**
- While riding, open 👥 **Friends** and press **Create a room**. Your player name is filled in.
- Share the invite link (`/?join=CODE`). Whoever opens it gets a **Join & ride** card.
- ⛳ **Golf invite** shares `/?join=CODE&at=golf`, which drops your friend on the first tee.

**What everyone sees**
- Each other's characters (his or hers, in your outfits) with name tags.
- Friends in their car, scooter or golf cart. When someone flies, sails or rides the train, only
  their name tag shows.
- Chat appears as bubbles over people's heads.

**How it works**
- Peer-to-peer over WebRTC (PeerJS, loaded at runtime, using the free PeerJS signalling server).
  The host relays everyone's position, so there is no backend.
- Only players are shared. Traffic and the clock run on each device.
- Some strict networks block peer-to-peer connections, because no TURN server is configured.

### Waris Palace (home)

**The house**
- A two-storey palace on its own block, with a garden, fountain, car park and helipad.
- The roof stays on while you are inside. X-ray views are in the panel.

**Things to do**
- Watch TV, shower, read the newspaper, or sleep.
- A **walk-in wardrobe**: choose tops, bottoms and shoes, plus glasses, hair and beard. Your choice
  is saved.

**Services**
- Gate, helicopter tour, lights, and AC with temperature control.

**Home gym**
- A power rack with a loaded barbell, a cable crossover with weight stacks, a rowing machine, an
  exercise bike, a punching bag, kettlebells, medicine balls, a Swiss ball, yoga mats, a pull-up
  bar and a wall screen running a HIIT round.

**CCTV with object detection**
- Four live camera feeds with YOLO-style detection boxes: class colour, label, confidence and a
  track id that stays on each object.
- See [Real YOLOv8](#real-yolov8-on-the-cctv-feeds-optional) for running the real model.

### Analytics modules

| Route | What it does |
|---|---|
| `/overview` | City KPIs, live traffic map, alerts, and links to every module |
| `/traffic` | 1k–9k vehicles, CV congestion detection on junction cameras, adaptive (max-pressure) vs fixed signals with an A/B benchmark, ambulance pre-emption, 10–15 min congestion forecast, heatmap |
| `/emergency` | Fire, flood, accident, gas leak (Gaussian plume, AEGL zones), earthquake (MMI, casualties vs beds), evacuation; timeline, units with ETAs, broadcasts |
| `/surveillance` | 7 analytics cameras: illegal parking, accidents, number plates, crowding, dumping, unattended objects, intrusion; event feed with escalation |
| `/environment` | AQI (CPCB), PM2.5/PM10 from 16 stations (IDW), source identification, noise, urban heat island, green cover, in-browser ridge-regression forecast |
| `/citizen` | Report potholes, garbage and leaks; track resolution; air and traffic near home; nearby services; live buses; alerts |
| `/queries` | Residents raise queries with a department and follow the conversation; officers answer from their department's inbox (see [Queries](#queries-)) |

---

## Controls

| Action | Keys / touch |
|---|---|
| Move | **W A S D** / arrows · on-screen pad |
| Run mode / sprint | **R** / **Shift** |
| Look around | Drag (mouse or touch) · first person: click to mouse-look, **Esc** to release |
| Zoom | Scroll wheel · pinch · **+ / −** |
| Change view (third ↔ first person; train: cab → window → aisle → chase) | **C** or **V** |
| Get in / out, or take over the marked vehicle (in a vehicle: swap to the one alongside) | **E** or **F** |
| Next vehicle in reach · siren (police, ambulance, fire) · respray | **Tab** · **L** · **P** |
| Switch vehicle | **B** |
| Plane: throttle / climb / dive / bank | **W S** / **↑ Space** / **↓ X** / **A D** |
| Emotes: wave, dance, sit, phone, flex | **1 2 3 4 5** |
| Horse (walk up, **E** to mount): pace up / down · gallop · steer · jump (trot+) / rear · get off | **W / S** · **Shift** · **A D** · **Space** (or **J**) · **E** |
| Portrait: close-up → bust → full figure → off · move round · expression | **K** · **← →** · **0–7** |
| Phone (apps: call, messages, camera, Pulsegram, PulseEats, games, maps, torch) | **P** |
| Sit and read / play (at a library desk, racing seat or chess table) · close | **E** · **Esc** |
| Pulse GP: steer · gas · brake · nitro · drift · camera · back on track · pause | **← →** · **↑** · **↓** · **Space** · **Shift** · **C** · **R** · **P** |
| Pet trick · shoot hoops / play golf | **G** · **Q** |
| Golf (addressing the ball): aim · club · swing | **A D** · **W S** · hold **Space** |
| Golf: auto shot (Assist) · call the cart · ride the cart to your ball | **Enter** · **T** · **Y** |
| Golf: hole flyover | **O** |
| Golf cart: to your ball · hole 1–3 tee · pace · cinematic camera | **Q** · **1 2 3** · **X** · **N** |
| Mute | **M** |
| Leave the ride | **Esc** |

The 📍 **Go to** menu jumps to home rooms, the museum (Dinosaur Hall, Treasury), the Grand
Library (steps, rotunda, stacks), the police station and the golf links. 🏠 **Home** opens the
palace services and CCTV. 👕 opens the wardrobe.

---

## Getting started

Requirements: **Node.js 20+** and npm.

```bash
git clone https://github.com/warismittal/urbanpulse.git
cd urbanpulse
npm install
npm run dev            # http://localhost:3000
```

Production build:

```bash
npm run build && npm start
```

The 3D models and Draco decoder load from a CORS-enabled host by default. To serve them yourself:

```bash
npm run fetch-city                       # downloads into public/models and public/draco
echo 'NEXT_PUBLIC_CITY_ASSETS=""' >> .env.local
```

---

## Real YOLOv8 on the CCTV feeds (optional)

Out of the box, the palace CCTV uses a **scene tracker**. Every person and vehicle the simulation
knows about is projected through the camera into a box (ground truth from the 3D scene, drawn in
YOLO style). It costs nothing and always works.

To run the **real YOLOv8n network** on the feed pixels instead:

1. Export the model to ONNX (Python, [Ultralytics](https://docs.ultralytics.com)):
   ```bash
   pip install ultralytics
   yolo export model=yolov8n.pt format=onnx imgsz=320 opset=12
   ```
2. Copy `yolov8n.onnx` to **`public/models/yolov8n.onnx`** and redeploy.

When that file is present, the app:

- loads `onnxruntime-web` from the jsDelivr CDN;
- runs the model with WebGPU when available, otherwise WASM;
- decodes the `[1, 84, N]` output (box plus 80 COCO class scores);
- applies confidence filtering and class-wise NMS;
- tracks objects across frames by IoU.

The panel then shows **"YOLOv8n · N ms / frame"**. Without the file, it says **"Scene tracker"**,
so it is always clear which one is running.

Code: `lib/city3d/vision.ts`.

---

## Project structure

```
app/                        Next.js routes (3D city at /, dashboards, queries, auth)
components/city3d/          CityView (canvas + panels), RideUI (ride HUD, home panel, wardrobe)
lib/city3d/
  engine.ts                 scene, models, sky/water/beach shaders, lights, post-processing, camera
  shaders.ts                water, foliage (per-tree greens + wind), facade tints, lit windows
  traffic3d.ts              traffic agents: IDM, path perception, junctions, signals, units, audit
  vehicles.ts               procedural vehicles and van liveries
  ride.ts                   walk / drive / fly / sail / train controller, cameras, collisions
  takeover.ts               vehicle takeover: handling, seats, eyes and cameras per vehicle; beacons
  cockpit3d.ts              aircraft cockpit with live instruments
  coach3d.ts                walk-through train coach interior
  avatar3d.ts, sculpt3d.ts  sculpted character, poses, outfits
  home3d.ts                 Waris Palace: rooms, activities, services, CCTV
  vision.ts                 CCTV object detection (YOLOv8 ONNX or scene tracker) + tracking
  golf3d.ts                 Waris Golf Links: course, fence, causeway, cart, ball physics, assist
  net.ts                    Friends mode: PeerJS rooms, invite links, remote players, chat
  district3d.ts             New Town layout, streets, trees, buildings
  heritage3d.ts, museum3d.ts  heritage quarter; museum halls, dinosaurs and the treasury
  library3d.ts              the Grand Library: platform, portico, dome, rotunda, stacks, readers
  police3d.ts               New Town Police Station: interior, K9, searchlight, helicopter
  wear3d.ts                 potholes, falling leaves, weathered (rusty / shimmering) metals
  boat3d.ts                 the detailed speedboat
  amenities3d.ts, artads.ts school, mall, hotel, parks, billboards and their artwork
  aircon3d.ts               AC units, ventilators and balconies placed on building surfaces
  world3d.ts                lamps, steam train, airliner, fair, boats, birds, horizon
  layers3d.ts, live3d.ts    emergencies, CCTV poles, air pillars, live ops
  daynight.ts, config.ts    24 h palette, places, road graph
lib/sim/                    2D simulations behind the dashboards (traffic, forecast, vision,
                            emergency, surveillance, environment)
lib/auth/                   accounts, sessions, roles and which areas each role opens
lib/store/                  city store (alerts, complaints), queries (localStorage)
docs/                       in-depth documentation (see below)
```

---

## Tech stack

- **Next.js 16**, **React 19**, **TypeScript**, **Tailwind CSS v4**
- **three.js r186**, plus `postprocessing` for the colour grade
- Procedural geometry and canvas textures throughout (no image assets for vehicles, signs or art)
- Optional **onnxruntime-web** (loaded at runtime) for YOLOv8
- **PeerJS** (loaded at runtime) for the friends mode

---

## Stakeholder sign-in

`/auth/login`: pick a role. Each role sees only its own areas. Demo password: `demo1234`.

| Role | Email | Opens |
|---|---|---|
| City Commissioner | commissioner@urbanpulse.gov.in | everything |
| Traffic Police | traffic@urbanpulse.gov.in | 3D, dashboard, traffic, surveillance |
| Emergency Operations | eoc@urbanpulse.gov.in | 3D, dashboard, emergency, traffic, surveillance |
| Environment Officer | pcb@urbanpulse.gov.in | 3D, dashboard, environment |
| Hospital & Ambulance | hospital@urbanpulse.gov.in | 3D, emergency, environment |
| Citizen | citizen@urbanpulse.in (or register) | 3D, citizen app |

Every role also opens **Queries**: citizens raise them, and officers answer for their department.

Also available: the **Ctrl/⌘ + K** command palette, the **SOS** button, and the notification bell.

---

## Connecting real data

- **Computer vision:** feed real detections (for example YOLO + ByteTrack + plate OCR over RTSP)
  into `detectAtNode` (traffic) and the surveillance scenes. The rules, events and UI consume the
  same shapes.
- **Sensors:** replace `stationReading` with CPCB or IoT readings.
- **Complaints and alerts:** `CityStoreProvider` is the single place to swap localStorage for an API.
- **Queries:** every read and write goes through `lib/store/queries.ts`, so pointing it at a
  `/api/queries` endpoint changes nothing in the UI. See [docs/queries.md](docs/queries.md).

---

## Deploying

The app deploys to **Vercel** as a standard Next.js project. Push to `main` and Vercel builds it.
No environment variables are required.

Optional: `NEXT_PUBLIC_CITY_ASSETS` sets where the 3D models load from (see
[Getting started](#getting-started)).

---

## Documentation

In-depth guides live in [`docs/`](docs/README.md):

| Guide | What's in it |
|---|---|
| [User guide](docs/user-guide.md) | Using every part of UrbanPulse, role by role |
| [Architecture](docs/architecture.md) | How the app fits together: routes, 3D engine, simulations, stores, auth |
| [Vehicles](docs/vehicles.md) | Taking over vehicles: profiles, swaps on the move, sirens, cameras |
| [Golf](docs/golf.md) | Course layout, ball physics and wind, Assist, cart routes and autopilot, adding a hole |
| [Queries](docs/queries.md) | Data model, lifecycle, departments, connecting a real API |
| [Multiplayer](docs/multiplayer.md) | Friends rooms: PeerJS, messages, what's shared |
| [Characters](docs/characters.md) | The sculpted avatar, wardrobe, dresses, adding an outfit |
| [Development](docs/development.md) | Setup, conventions, testing, storage keys, troubleshooting |
| [Changelog](CHANGELOG.md) | What changed in each update |
| [Contributing](.github/CONTRIBUTING.md) | Workflow, checks before a PR, issue and PR templates |

---

Built by **Waris** · [github.com/warismittal](https://github.com/warismittal)
