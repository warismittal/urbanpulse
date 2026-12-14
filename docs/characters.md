# Characters

Code:
- `lib/city3d/sculpt3d.ts`: the sculpted body and head.
- `lib/city3d/avatar3d.ts`: rig, poses, clothing details, eyes and hair.
- `lib/city3d/ride.ts`: the `WARDROBE` and `heroLook()`.
- `RideUI.tsx`: the wardrobe panel.

## How a hero is built

1. **Sculpt.** The body and head are modelled as signed-distance fields, combined with smooth
   unions and subtractions, then meshed with surface nets (`polygonize`).
   - Primitives: ellipsoids, cones, `Fn` for custom shapes such as a skirt, and `Bumpy` for cloth
     and hair noise.
2. **Skin.** `paintBody` gives every vertex:
   - a **colour key** from the nearest primitive's tag (`skin`, `top`, `jeans`, `sash`, `skirt`…);
   - **bone weights** from distance falloff.

   The head and hands are rigid.
3. **Cache.** Sculpting takes about 1.5–2 s, so the result is cached by the look (`SCULPTS`,
   keyed by the JSON of the options).
4. **Dress up.** `avatar3d.ts` adds the details that aren't sculpted:
   - eyes, lids and lashes;
   - glasses, earrings, a hood or collar;
   - fly stitch and pockets;
   - shoes (sneakers or ballet flats).

## Options

```ts
sculptHero(defs, {
  hoodie, gym, curly, beard,
  female?: boolean,                       // her body and face
  long?: "long" | "ponytail",             // her hair
  dress?: { hem, flare, sleeve: "puff" | "short" | "strap", dots },
  pal: { skin, lips, hair, beard, top, trim, tee, zip, jeans, belt, steel, nail, dots? },
});
```

**Her body:**
- narrower shoulders and back, a cinched waist and fuller hips;
- slimmer arms and smooth bare legs (under a dress);
- a slim neck set back for a clean jawline.

**Her face:**
- a soft heart shape: apple cheeks, a short lower face and a small rounded chin;
- fine arched brows, eyes set into the face, a slight smile and a rosy blush;
- in the avatar layer: larger warm irises and thicker lashes with a flick.

**Dresses:**
- **Bodice:** one fabric from the bodice to the hem, with a scoop neckline (or straps) and a sash
  at the natural waist.
- **Skirt:** a pleated, flared `Fn` cone from the waist over the hips to the hem.
- **Movement:** the lower skirt takes up to 60 % weight from the thighs, so it swings with the
  stride instead of letting the legs poke through.
- **Polka dots:** painted per vertex (`pal.dots`).

## Poses

`Avatar.target(state)` returns joint rotations for each `AvatarState` (`idle`, `walk`, `run`,
`drive`, `wave`, `dance`, `sit`, `golfaddr`, `golfhit`…). `apply()` blends toward them, with a
faster blend for the golf swing. See [golf.md](golf.md#the-swing) for the swing.

## The wardrobe

In `ride.ts`:

- `WARDROBE` has these lists:

  | List | Contents |
  |---|---|
  | `tops` | hoodies, bombers, gym |
  | `bottoms` | jeans |
  | `shoes` | sneakers |
  | `dresses` | hers |
  | `flats` | hers |

- **The pick:** `WardrobePick` stores his `top`, `bottom` and `shoes`, and her own `herTop`,
  `herBottom` and `herShoes`, plus glasses, hair, beard and `body`. It is saved in
  `localStorage["urbanpulse:wardrobe"]`.
- **Building the look:** `heroLook()` merges the base look, the chosen items and, for her, the
  `HER` base (skin, hair, earrings).

### Adding a dress

Add an entry to `WARDROBE.dresses`:

```ts
{ id: "teal-wrap", label: "Teal wrap dress", swatch: "#1f7a74",
  look: { outfit: "dress", jacket: "#1f7a74", trim: "#f2e6c9",
          dress: { hem: 0.45, flare: 0.15, sleeve: "short" } } }
```

| Field | Meaning |
|---|---|
| `jacket` | Fabric colour |
| `trim` | Sash colour |
| `hem` | Metres below the hip joint (0.34 skater → 0.62 evening) |
| `flare` | Extra skirt radius at the hem |
| `sleeve` | `puff`, `short` or `strap` |
| `dots` | Optional polka-dot colour |

It appears in the wardrobe automatically.

### Adding a top for him

Add to `WARDROBE.tops` with `outfit: "hoodie" | "bomber" | "gym"` and the `jacket`, `trim` and
`tee` colours.
