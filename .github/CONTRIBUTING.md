# Contributing to UrbanPulse

**Live demo:** https://urbanpulse-snowy.vercel.app

Thanks for helping. UrbanPulse is a front-end-only Next.js app: a 3D smart-city twin plus
analytics dashboards. Everything runs in the browser.

## Getting set up

```bash
git clone https://github.com/warismittal/urbanpulse.git
cd urbanpulse
npm install
npm run dev        # http://localhost:3000
```

Sign in with any demo account (password `demo1234`); see the
[user guide](../docs/user-guide.md#1-signing-in).

## Where things live

- [Architecture](../docs/architecture.md): routes, the 3D engine and its layers, stores, auth.
- [Development](../docs/development.md): conventions, storage keys, troubleshooting.
- Topic guides: [vehicles](../docs/vehicles.md), [golf](../docs/golf.md),
  [queries](../docs/queries.md), [multiplayer](../docs/multiplayer.md),
  [characters](../docs/characters.md).

## Making a change

1. Branch from `main` (`feature/…` or `fix/…`).
2. Keep 3D geometry merged per material, colours in vertex colours, and randomness seeded
   (see [development.md](../docs/development.md)).
3. Name collision materials so they classify correctly (`*_asphalt`, `*_grass`, `*_stone`…), and
   keep open overhead shapes (domes, planes) out of collision meshes.
4. Every control needs a key **and** an on-screen button, reachable by keyboard and labelled for
   screen readers.

## Before you open a pull request

- [ ] `npx tsc --noEmit` passes.
- [ ] `npm run lint` passes.
- [ ] `npm run build` succeeds.
- [ ] You've tried the change in the browser (desktop, and a phone-sized window for UI).
- [ ] Docs updated: the README and the matching `docs/` guide, plus a line in
      [CHANGELOG.md](../CHANGELOG.md).

## Reporting bugs and ideas

Use the issue templates: **Bug report** or **Feature request**. For 3D bugs, say where in the city
it happened (the 📍 Go to place or the nearest landmark), which mode you were in (walk, car,
taken-over vehicle, plane…), and your browser and GPU.
