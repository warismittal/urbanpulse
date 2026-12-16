# UrbanPulse documentation

**Live demo:** https://urbanpulse-snowy.vercel.app

These guides go deeper than the [project README](../README.md). Start with the user guide if
you want to use UrbanPulse, or with the architecture guide if you want to change it.

| Guide | For | What's in it |
|---|---|---|
| [User guide](user-guide.md) | Everyone | Signing in, the 3D city, riding, golf, friends, queries, the dashboards |
| [Architecture](architecture.md) | Developers | Routes, the 3D engine and its layers, simulations, stores, auth, data flow |
| [Vehicles](vehicles.md) | Developers | Taking over vehicles: profiles, targets, swaps on the move, sirens, cameras, adding a vehicle |
| [Golf](golf.md) | Developers | Course layout, ball physics, Assist, swing timing, cart autopilot, adding a hole |
| [Queries](queries.md) | Developers | Data model, lifecycle, departments, routing, connecting a real API |
| [Multiplayer](multiplayer.md) | Developers | Friends rooms over PeerJS: messages, shared state, limits |
| [Characters](characters.md) | Developers | Sculpted avatars, poses, wardrobe, dresses, adding an outfit |
| [Games, reading & phone](games.md) | Developers | Waris Game Zone (live chess and racing), chess engine, Pulse GP 3D racer, the reading shelf, the phone and PulseEats deliveries |
| [Horses](horses.md) | Developers | The riding meadow, sculpted horses, gaits, tack, riding controls, adding a horse |
| [Development](development.md) | Developers | Setup, conventions, testing, storage keys, deploying, troubleshooting |
| [Changelog](../CHANGELOG.md) | Everyone | What changed in each update |
| [Contributing](../.github/CONTRIBUTING.md) | Contributors | Workflow, checks before a pull request, issue and PR templates |

## At a glance

- **Front end only.** Next.js 16 + React 19 + three.js r186. There is no backend: everything is
  simulated in the browser and saved in `localStorage`.
- **Two halves.** The 3D digital twin at `/`, and the analytics modules (`/overview`, `/traffic`,
  `/emergency`, `/surveillance`, `/environment`, `/citizen`, `/queries`).
- **Roles.** Each sign-in role (Commissioner, Traffic, Emergency, Environment, Hospital, Citizen)
  sees only its own areas.
- **Play mode.** *Ride the city* lets you walk, drive, fly, sail, ride the train, take over any
  vehicle on the road, play golf and invite friends.
