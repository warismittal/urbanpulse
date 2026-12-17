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
  dress?: { hem, flare, sleeve: "puff" | "short" | "strap" | "long", dots },
  pullover?, pattern?: "stripes" | "eyelet" | "floral", offShoulder?, crop?, wide?, boots?,
  openShirt?, wavy?, stubble?, bangs?,
  swept?, chestHair?, veins?,             // update 31
  pal: { skin, lips, hair, beard, top, trim, tee, zip, jeans, belt, steel, nail, dots?, jacket?, boot? },
});
```

**Her body:**
- soft, narrow shoulders, a slim ribcage, a small waist, and full, rounded hips and seat;
- a natural bust (a gentle upper slope, fuller below, set slightly apart) that shapes every
  garment, with a soft valley under a dress;
- collarbones that show with an open neckline;
- slimmer arms (no muscle bulk) and smooth bare legs under a dress;
- a slim neck set back for a clean jawline.

**Her face:**
- a soft oval: high cheekbones, apple cheeks, a clean jawline tapering to a small, softly pointed
  chin;
- a slim nose with a refined, slightly upturned tip and small nostrils;
- full lips with a cupid's bow, a philtrum and soft corners;
- finer ears with a lobe;
- in the avatar layer: larger warm irises, long upper lashes fanning out, a lower lash line and a
  flick at the outer corner.

**Her hair:** long with soft waves, optional **curtain bangs** (a layer on the forehead parted in a
soft inverted V, sweeping to the cheekbones), or a ponytail. Accessories: hoops or **jhumkas**
(gold bell, pink beads, pearl fringe), a bindi, a tortoiseshell claw clip, a fine gold necklace
with a star, and small rectangular sunglasses.

**His build:** broad pecs with a clear lower edge. Bare (gym) or in an open shirt you also see a
six-pack in four rows, the linea alba, obliques and the V at the hips, serratus, traps, lats and
collarbones; bare arms get bigger deltoids, biceps, triceps and forearms.

**His face:** lean and angular — a square jaw with defined angles and corners, a strong chin, high
cheekbones, a straight nose with a firm tip, firmer lips, and a philtrum.

**His hair and beard:** natural **waves** (volume on top, locks falling over the forehead, over the
ears and to the nape), curls or a quiff; a full beard or close **stubble** (dark hair over skin, so
it reads as shadow). A silver chain and a hoop earring are optional.

**Tops and trousers:**
- `pullover`: a plain knit or blouse with a soft scoop neck.
- `pattern`: stripes ring the sleeves (measured along the arm), eyelet cut-work flowers, or
  scattered flowers with leaves, all in `pal.dots`.
- `offShoulder`: the neckline runs low across the shoulders, lower on the left, with a folded edge.
- `crop`: a cropped jacket (`pal.jacket`, leather) over the shoulders and sleeves, open at the
  front, ending under the bust, with a lapel edge and hem band.
- `wide`: wide-leg trousers flaring to the floor (worn under a dress for the anarkali).
- `boots`: knee boots painted below the knee; `avatar3d` adds a boot foot with a block heel.
- `openShirt`: a thin shirt open in a deep V to the navel, placket edges a shade darker.

**Dresses:**
- **Bodice:** one fabric from the bodice to the hem, with a scoop neckline (or straps) and a sash
  at the natural waist.
- **Skirt:** a pleated, flared `Fn` cone from the waist over the hips to the hem.
- **Movement:** the lower skirt takes up to 60 % weight from the thighs, so it swings with the
  stride instead of letting the legs poke through.
- **Polka dots:** painted per vertex (`pal.dots`).

**Update 31 (built from reference photos):**
- **His hair** `swept`: thick, swept back and to the side with a lift at the front, a side
  parting, soft front-to-back waves; shorter over the ears and at the nape.
- **His beard:** fuller and groomed, with a clean, low cheek line; heavy straight brows; light
  grey-green irises with a darker limbal ring (`AvatarLook.eyes`).
- **Body detail masks:** `paintBody` writes a `feat` attribute (x chest hair, y veins, z moles)
  that the figure shader turns into fine detail at pixel scale: chest hair over the pecs and a
  line down the stomach, blue-green veins along the forearms and biceps, a few small moles.
- **Glutes** for him, a fuller, lifted seat for her; fuller pecs when he's bare.
- **Her waves** (`hairStyle: "waves"`): `hair3d.ts` builds ~600 tapered, wavy ribbon strands from
  the back of the scalp to the waist, lying on the back (`backOf` reads the body surface), in
  clumps that share a wave, dark at the roots fading to `tips`. They are skinned to the same
  skeleton as the body (head → neck → chest → spine) and their shader trails and swings them.
- **Skirt flow:** `paintBody` writes `flow` (0 at the waist, 1 at the hem); hero figures get their
  own material (`heroMaterial()`) whose `uFlow` uniform is driven by damped springs from speed
  and turning, so a skirt trails, swings out on turns and ripples at the hem.
- **Expressions:** `faceMorphs` builds morph targets for the head (smile, grin, browUp, browDown,
  smirk, pout), shared by the hair/brow/beard shells. `Avatar.expression` eases between
  `neutral`, `smile`, `grin`, `smoulder`, `wink`, `smirk`, `pout`, `surprised` (shapes plus
  eyelids and a head tilt). Her neutral face has a soft smile.

**Update 32 (new references):**
- **His hair** `hairStyle: "flow"`: the wavy sculpted cap plus ~400 strands (`buildWaves`,
  `length: "collar"`) from the back and sides to the collar, close to the head; colour from the
  Style row (dark, brown, caramel) with lighter ends (`tips`).
- **His build** `muscle` (default on): big shoulders, arms and chest in any top; an open shirt
  gets a standing collar and open collar points; a curb chain of 84 links lying on the chest.
- **Her hair:** `framing` adds ~70 face-framing lengths from the temples, past the cheeks and over
  the front of the shoulders. **Nose pin**, rosier cheeks.
- **Kurtas:** a dress with `leggings` (churidar under the kurta, painted in `pal.jeans`) and a
  `dupatta` (`buildDupatta`: two pleated sheer panels over the shoulders with a lace border and
  embroidered flowers, transparent, swaying with the walk).
- **Eyelids:** the lid's rest angle tucks it behind the eye, so expressions use ~1.4 (relaxed,
  hooded), ~1.8 (half-closed) and 2.3 (shut); hers sit a little more open.
- **Props:** `Avatar.prop("phone" | "book" | "box", on)` (the phone's screen colour and torch
  too); `Avatar.arms` keeps the arms busy (carry, call, look at the phone) over a walk or idle.

## Portrait face, sweat and pump

- **Portrait face:** `AvatarLook.portrait` is the URL of an aligned face texture. The head is
  sculpted smooth (`HeroOpts.portrait`: no carved eyes, lids, brows or mole) and the figure shader
  projects the art from head space: `uFaceRect` = (x0, y0, w, h) = (−0.09, −0.05, 0.18, 0.24),
  eyes at (±0.036, 0.0985), mouth at y 0.0305 (below the mouth the art is stretched to the 3D
  chin). A per-vertex `photo` weight limits it to the forward-facing skin. Blinks and expression
  lids are painted (`uLids`, 0 open → 1 shut). Stubble shells (sparse, fine) grow over it.
  To make a new texture: mark both eye centres and the mouth centre in the reference, solve the
  affine map head → image, resample into the rect (512×683), partly de-light it and feather an
  oval alpha.
- **Sweat:** `Avatar.sweat = 0…1` — glossier skin, cell-noise beads (roughness + bumped normal).
- **Pump:** `Avatar.pump(arms, chest, back, legs)` swells the matching vertices (the body's
  `musc` attribute; legs stored as 1 − amount) along their normals and brings up the veins.
  `Ride` drives both from the workout.

## Poses

`Avatar.target(state)` returns joint rotations for each `AvatarState` (`idle`, `walk`, `run`,
`drive`, `wave`, `dance`, `sit`, `golfaddr`, `golfhit`, `ride`, `flex`, `call`, `selfie`,
`racing`, `chess`, `readbook`, `readstand`, `carry`…). `apply()` blends toward
them, with a faster blend for the golf swing. See [golf.md](golf.md#the-swing) for the swing.

- **Her walk:** feet placed on one line, a shorter, lighter step with less heel strike, more hip
  roll and sway (the hips move sideways too), shoulders back, arms close with soft wrists that
  lag the shoulder; her idle is a contrapposto (weight on one leg, hip out, shoulders tilted).
- **`ride`:** a deep seat with the thighs round the barrel and heels down, hands low over the
  withers; leans forward and follows the horse as the pace rises.
- **`flex`:** a double-biceps pose.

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
