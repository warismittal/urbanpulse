# UrbanPulse — Smart City Command Centre

**Live demo:** https://urbanpulse-snowy.vercel.app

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
- Every tree has its own shade of green, from deep forest to sunlit yellow-green, and leaves and
  flowers sway in the wind.
- Building colours drift slightly from block to block.
- Rooftop AC condensers and ventilators, wall-mounted AC units, and balconies with railings and
  pot plants.
- Artistic billboards: New Town Art Week, VARWIX, Lofi Coffee and a clean-air campaign.

**Life in the city**
- A heritage steam train with a level crossing, and an airliner on its full circuit.
- A riverside fair, boats, birds, an adventure zone, farms and a camp.

**New Town**
- A planned district with a school, mall, hotel, sports park, nursery and heritage quarter.
- A two-hall museum with a Tyrannosaurus rex, lit from inside at night.
- **New Town Police Station**: a two-storey station with patrol cars, a jeep, bikes, a sentry box,
  a boom barrier, a flag and officers on the beat.

### Ride the city (🎮 *Ride the city*)

**Walk or run**
- Orbit camera with zoom: drag to look around, scroll or pinch to zoom.
- First-person "eyes" view: click to mouse-look, with a natural head bob and a wide field of view.
- You can enter buildings and climb stairs.

**Drive**
- Drive your own car: pick the model, paint, rims and wing.
- Or **jump into any other car** in traffic or parked (press **E** next to it). Cars you leave stay
  parked where you left them.

**Fly**
- A light aircraft with a **real cockpit view**: an instrument panel with live airspeed,
  attitude, altitude, heading, climb and RPM, a yoke that moves with your inputs, and window frames.

**Train**
- Ride the steam train in four views: cab, window seat, **walk the saloon coach aisle** (seats,
  luggage racks, lamps, passengers), and chase.

**Boat, bike and pet**
- A speedboat and a motorbike.
- A pet dog or cat that follows you.

### Play as Waris or as her

Choose the character in 👕 **Wardrobe → Character**:

- **👦 Waris**, with a quiff or curly hair and an optional beard.
- **👧 Her**, with long hair or a ponytail and small gold hoops. She has a soft, slim build and a sweet, rounded face (apple cheeks, a small chin, fine arched brows, lashes and a slight smile).
  - **Dresses & frocks:** rose frock with puff sleeves, yellow sundress, polka-dot frock, lilac skater dress, white summer dress, red evening dress, mint floral frock and a little black dress. Skirts flare and swing with her stride.
  - **Ballet flats** in blush, black, gold or red, plus all the sneakers.
  - Her outfit is saved separately from Waris's.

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
- Parked by the clubhouse. Press **E** next to it to drive.
- 🛺 **Ride the cart to my ball** (**Y**) brings the cart to you, puts you in it and drives you to
  your ball, where you hop out ready to play. Steer or brake to take over.
- In the cart, **Q** (🛺 **Drive me to my ball**) does the same from wherever you are.
- Press **T** (📣 **Call the cart**) to bring it to you anywhere on the course.

**Playing a shot**
- **Q** walks you straight to your ball and addresses it.
- **A / D** aim, with a guide that shows where the ball will land.
- **W / S** change club: driver, 7-iron, wedge or putter.
- **Hold Space** to swing. The backswing follows the power meter; let go and the downswing
  strikes the ball at impact, then follows through.
- Each strike has its own sound, and there is a sound for the cup and for the pond.

**Assist (on by default)**
- **Enter** or 🎯 **Auto shot** plays a full swing with the club and power picked for the pin.
  Assist plays each candidate shot out in full (carry, bounces, roll, pond, fence) and picks
  the one that finishes closest to the hole.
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

### Sign in 👤

- In the city you play under your UrbanPulse account name. Tap the chip next to **Ride the
  city** to change the name friends see or who you play as (👦 Waris or 👧 Her).
  Change it or sign out from the chip next to **Ride the city**.
- The profile is saved on this device; there's no password or account server.
- Your name is what friends see in rooms and on the golf course. You can also just look around
  as a guest.

### Ride with friends 👥

**Start a room**
- While riding, open 👥 **Friends**, set your name, and press **Create a room**.
- Share the invite link (`/?join=CODE`). Whoever opens it gets a **Join & ride** card.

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

---

## Controls

| Action | Keys / touch |
|---|---|
| Move | **W A S D** / arrows · on-screen pad |
| Run mode / sprint | **R** / **Shift** |
| Look around | Drag (mouse or touch) · first person: click to mouse-look, **Esc** to release |
| Zoom | Scroll wheel · pinch · **+ / −** |
| Change view (third ↔ first person; train: cab → window → aisle → chase) | **C** or **V** |
| Get in / out of a vehicle (your own or any other car) | **E** or **F** |
| Switch vehicle | **B** |
| Plane: throttle / climb / dive / bank | **W S** / **↑ Space** / **↓ X** / **A D** |
| Emotes: wave, dance, sit, phone | **1 2 3 4** |
| Pet trick · shoot hoops / play golf | **G** · **Q** |
| Golf (addressing the ball): aim · club · swing | **A D** · **W S** · hold **Space** |
| Golf: auto shot (Assist) · call the cart | **Enter** · **T** |
| Mute | **M** |
| Leave the ride | **Esc** |

The 📍 **Go to** menu jumps to home rooms, the museum and the dinosaur hall. 🏠 **Home** opens the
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
app/                        Next.js routes (3D city at /, dashboards, auth)
components/city3d/          CityView (canvas + panels), RideUI (ride HUD, home panel, wardrobe)
lib/city3d/
  engine.ts                 scene, models, sky/water/beach shaders, lights, post-processing, camera
  shaders.ts                water, foliage (per-tree greens + wind), facade tints, lit windows
  traffic3d.ts              traffic agents: IDM, path perception, junctions, signals, units, audit
  vehicles.ts               procedural vehicles and van liveries
  ride.ts                   walk / drive / fly / sail / train controller, cameras, collisions
  cockpit3d.ts              aircraft cockpit with live instruments
  coach3d.ts                walk-through train coach interior
  avatar3d.ts, sculpt3d.ts  sculpted character, poses, outfits
  home3d.ts                 Waris Palace: rooms, activities, services, CCTV
  vision.ts                 CCTV object detection (YOLOv8 ONNX or scene tracker) + tracking
  golf3d.ts                 Waris Golf Links: course, golf cart, ball physics, scorecard
  net.ts                    Friends mode: PeerJS rooms, invite links, remote players, chat
  district3d.ts             New Town layout, streets, trees, buildings
  heritage3d.ts, museum3d.ts  heritage quarter and the museum halls
  police3d.ts               New Town Police Station
  amenities3d.ts, artads.ts school, mall, hotel, parks, billboards and their artwork
  aircon3d.ts               AC units, ventilators and balconies placed on building surfaces
  world3d.ts                lamps, steam train, airliner, fair, boats, birds, horizon
  layers3d.ts, live3d.ts    emergencies, CCTV poles, air pillars, live ops
  daynight.ts, config.ts    24 h palette, places, road graph
lib/sim/                    2D simulations behind the dashboards (traffic, forecast, vision,
                            emergency, surveillance, environment)
lib/auth/, lib/store/       roles and access, alerts and complaints (localStorage)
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

Also available: the **Ctrl/⌘ + K** command palette, the **SOS** button, and the notification bell.

---

## Connecting real data

- **Computer vision:** feed real detections (for example YOLO + ByteTrack + plate OCR over RTSP)
  into `detectAtNode` (traffic) and the surveillance scenes. The rules, events and UI consume the
  same shapes.
- **Sensors:** replace `stationReading` with CPCB or IoT readings.
- **Complaints and alerts:** `CityStoreProvider` is the single place to swap localStorage for an API.

---

## Deploying

The app deploys to **Vercel** as a standard Next.js project. Push to `main` and Vercel builds it.
No environment variables are required.

---

Built by **Waris** · [github.com/warismittal](https://github.com/warismittal)
