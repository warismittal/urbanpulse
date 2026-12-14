# Development

## Setup

You need **Node.js 20+** and npm.

```bash
git clone https://github.com/warismittal/urbanpulse.git
cd urbanpulse
npm install
npm run dev        # http://localhost:3000
```

| Script | Does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` / `npm start` | Production build and serve |
| `npm run lint` | ESLint (Next.js config) |
| `npm run fetch-city` | Download the 3D models and Draco decoder into `public/` to self-host them |

The 3D models load from a CORS-enabled host by default (`NEXT_PUBLIC_CITY_ASSETS`). To use your
own copy, run `npm run fetch-city`, then set `NEXT_PUBLIC_CITY_ASSETS=""` in `.env.local`.

## Conventions

**TypeScript**
- Use strict TypeScript throughout. Pages are client components (`"use client"`).

**3D code**
- Keep 3D code in `lib/city3d/` as plain classes.
- Each class builds in its constructor, ticks from `engine.onFrame`, and cleans up in
  `dispose()`.
- React never owns three.js objects.

**Procedural assets**
- Build geometry from `parts.ts` helpers (`at`, `tint`, `mergeParts`, `canvasTexture`) and merge
  it per material to keep draw calls low.
- Name materials for the collision index (`grass`, `asphalt`, `pavement`, `water`, `leaf`…). See
  [architecture.md](architecture.md#collision-and-ground-ridets--groundindex).

**Colours and deterministic layout**
- Vertex colours carry most of the palette.
- Keep randomness deterministic: use a seeded `rnd()`.
- When indexing a palette from world coordinates, wrap negative indices:
  `((i % n) + n) % n`. A negative index once turned the golf trees white.

**UI**
- Use the design-system primitives in `components/ui` and `components/common/kit.tsx`.
- Make every control reachable by keyboard and labelled for screen readers.
- Add `aria-live` to anything that announces results.

**Stores**
- Each store exposes a hook and plain functions, so it can be swapped for an API later.

## Testing

The repo doesn't ship an automated test suite yet. Each update is checked headlessly in Node
with esbuild and a small geometry-only mock of three.js, so the world modules can be built and
stepped without a GPU. These scripts live outside the repo for now; the table lists what they
check, as a guide for adding tests here.

| Area | What's checked |
|---|---|
| Life simulation | City life, home routines, games and live ops run for simulated hours without errors |
| Ride | Entering and leaving vehicles, parking and loaner cars |
| Walkability | Walking the causeway, the footbridge and every hole; the fence blocks; ground under the cart; the library steps, hall, rotunda and stacks; the police station door |
| Vehicles | Takeover targets on foot, Tab cycling, parked emergency units, swap candidates alongside; seat and eye placement rendered for every vehicle; friends see the right vehicle |
| Golf | 18 Assist holes and manual shots; pond and fence; lip-outs; penalties; wind aim; cart routes between every pair of stops stay off the pond, bunkers and greens |
| Multiplayer | Two `Friends` instances host, join, exchange state and chat, and leave |
| Characters | His and her sculpts in every outfit, rendered with a software rasteriser for visual review |
| Queries | Raise → answer → follow-up → forward → rate, and department guessing |

Before shipping, run the type check (`npx tsc --noEmit`) and `npm run build`.

## Browser storage keys

| Key | Holds |
|---|---|
| `urbanpulse_users`, `urbanpulse_session` | Registered accounts and the signed-in session |
| `urbanpulse_state_v1` | Alerts and complaints |
| `urbanpulse_queries` | Queries |
| `urbanpulse_theme` | Light/dark theme |
| `urbanpulse:wardrobe` | Outfit picks for both characters |
| `urbanpulse:profile`, `urbanpulse:name` | Player name and character in the city |
| `urbanpulse:car`, `urbanpulse:pet` | Your car and pet |
| `urbanpulse:golf-best`, `urbanpulse:golf-assist` | Best golf round, Assist on/off |

To reset the demo, clear the site's storage in the browser's dev tools.

## Deploying

The app deploys to Vercel as a standard Next.js project. Pushing to `main` builds and deploys
automatically, and no environment variables are required.

Updates are usually applied from a zip:

```bash
cd ~/Downloads/urbanpulse
unzip -o ~/Downloads/urbanpulse-updateNN.zip
git add . && git commit -m "…" && git pull --rebase origin main && git push
```

## Troubleshooting

**The 3D city stays grey or blank**
- Check that WebGL is enabled, and that hardware acceleration is on in the browser settings.
- Close other GPU-heavy tabs and reload.

**Shots or animations look slow**
- The simulation catches up to a quarter second per frame. Below about 4 fps it will still lag.
- Close other heavy tabs.

**"Couldn't open a room" or friends can't join**
- A strict network is blocking WebRTC. Try mobile data.
- See [multiplayer.md](multiplayer.md#limits).

**A page says you can't open it**
- That role doesn't have access. Sign in as the Commissioner to see everything.

**Queries don't appear in another browser**
- Queries are saved per browser. Use two tabs in the same browser, or connect an API (see
  [queries.md](queries.md#connecting-a-real-api)).
