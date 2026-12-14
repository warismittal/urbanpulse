# Multiplayer: Friends rooms

- Code: `lib/city3d/net.ts` (`Friends`, `Remote`); the UI is `FriendsPanel` in
  `components/city3d/RideUI.tsx`.
- Rooms are peer-to-peer over WebRTC using [PeerJS](https://peerjs.com). PeerJS is loaded from a
  CDN only when a room is created or joined, and signalling goes through the free PeerJS cloud
  server. There is no backend of our own.

## Topology

```
          ┌──────── guest A
host ─────┼──────── guest B        star: every guest connects to the host,
          └──────── guest C        the host relays messages to everyone else
```

- **Creating a room:** the host registers the peer id `urbanpulse-room-CODE`, where `CODE` is 6
  letters or digits (from an alphabet without look-alikes such as 0/O and 1/I/L).
- **Invite links:** `/?join=CODE`. `&at=golf` makes the joiner start on the first tee.
- **Leaving:** when the host leaves, the room closes for everyone.

## Messages

```ts
type Msg =
  | { t: "hello"; id; name; look }        // join / name or outfit change
  | { t: "roster"; players: [...] }       // host → new guest: who's here
  | { t: "s"; id } & NetState             // state, 10 times a second
  | { t: "chat"; id; name; text }
  | { t: "bye"; id };

interface NetState {
  x; y; z; yaw;           // position and heading
  mode;                   // walk | car | cart | bike | plane | boat | train
  state;                  // avatar animation (idle, run, golfaddr, golfhit…)
  v;                      // speed
  paint?;                 // car colour
  ball?: [x, y, z];       // your golf ball, when on the course
  golf?;                  // "hole 2 · 3 shots"
}
```

## On each device

- **Remote players** are drawn with your avatar system: the right character and outfit, a name
  tag, and a car or golf cart when driving.
  - Positions are interpolated smoothly between updates.
  - When someone flies, sails or rides the train, only their name tag shows.
- **Chat** appears as a bubble over the speaker for a few seconds, and in the panel.
- **Golf:** a remote player's ball is shown with a pink marker, and their score on the name tag.
  A new `golfhit` state replays their swing.

## Not shared

Traffic, the clock and the ball physics run on each device. Only players are shared.

## Limits

- **Connectivity:** there is no TURN server, so some strict networks (corporate or campus NAT)
  can't connect. Mobile data usually works. Adding a TURN server to the PeerJS config would fix it.
- **Room size:** the host relays everything, so keep rooms small (around eight players).
- **Trust:** there is no authentication on rooms. Anyone with the code can join.
