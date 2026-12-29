# Art direction

The user's words (2026-12-22): **low-ish poly, colour on the flat side, heavy emphasis on lighting
for depth. Not Flash, and not overly simple.** Today's look reads as cartoonish and Flash-like. They
"darn hate realism". This note is the lead developer's reading of that, to be adjusted from what the
first assets show.

The user accepted the Slackwater test and Briar's new look as the direction for MVP-2 (2026-12-22),
to be reviewed after MVP-2 in case it needs a pivot.

## Why today reads as Flash

- **Smooth, rounded primitives** (capsules, spheres, cones) with no edges for light to catch.
- **One saturated colour per object**, with nothing in it: no change across a surface, no wear.
- **Flat ambient light**, so objects don't sit in their world: no darkening where things meet, little
  difference between lit and unlit sides.
- **Few things at one scale:** large shapes with no smaller detail between them.

## The rules

1. **Faceted, not smooth.** Flat-shaded faces. Every hard edge gets one small chamfer, so a thin line
   of light runs along it. That one rule does the most against the Flash look.
2. **Colour per face, quietly.** A material is a colour plus a small variation from face to face (a
   few percent of value and hue), so a plank deck is many planks rather than one brown.
3. **Muted base colours, light brings the saturation.** Base colours are greyed and mid-valued. Warm
   lamps and the cold green of the sea and the Bloom give the scene its colour, and its contrast.
4. **Contact shadow is baked in.** Ambient occlusion baked into vertex colours: darker where a crate
   meets the deck, under eaves, in corners. Flat colour, but objects sit.
5. **Three scales of detail.** Big shapes (a barge), medium (crates, bollards, rails), small (rope
   coils, bolts, bottles, tins). The small scale is cheap and is what makes a place feel lived in.
6. **Wear and story.** Things are salvaged, patched and lashed together: rust streaks as darker faces,
   mismatched planks, tarps, rope. Slightly wrong, never grim. One small imperfection can carry a
   feeling: the user loved the single broken bulb on a string of lights (2026-12-22).
7. **Low-ish poly.** A prop is some hundred triangles, up to 2000; a building-sized piece several thousand.
   Silhouettes are clean from the game's camera.

- **Heavier is more, not larger.** What is only scaled up has coarser details, and "stops reading like a cool effect and becomes more of a PNG"
  (the user, 2026-12-29). A heavy shot is several fine strands that wind around each other, each as detailed as a light one.

## Light

- **Warm against cold:** lamps, string lights and fire barrels in orange, against the green glow of the
  sea and the conduit, and a dim blue night.
- **Pools of light** define where to walk, as lamps do in the rift.
- **Emissive bits** (bulbs, windows, the sea's glow) carry colour into the dark.

## Impact

The user's rule (2026-12-28): **an impactful action leaves three marks: target, lighting and the ground.** It is a trial with fire
and kinetic, and the other elements follow once the user has played it.

- **Strength goes by weight.** A light attack gets a glow and at most a faint mark, a heavy one all three, and the slam of a
  boss the most. If everything is impactful, nothing is. `strikeWeights.ts` derives it from what an effect is and how much ground it hits.
- **Many small ones are the same thing, smaller.** A pellet is a shot of its element at half the size, see `PartStart.size`, never a shape of
  its own. What all of them share, such as the blast in front of the muzzle, is one effect, and each hits where it lands.
- **Two elements together can be more than one in the colours of the other.** A pair may say what it `leaves`, see `pairShapes.ts`: it strikes as
  one, and the other breaks out along the path of that, see `mixLooks` and `Look.path`. Each keeps its own colours.
- **An element says what it does to the ground** in the `ground` of its look, see `groundLook.ts`. Effects ask for it, and skills don't know of it.
- **Light and marks change the floor that is there,** see `floorPaint.ts`: they darken or brighten it, so that its seams, its
  shadows and its colour stay.
- **A swing shows all that it hits.** What comes off the weapon rolls out to the edge, the air in between moves, and the floor below shows a short trace of the element, exactly as large as the area. Each look has both in
  `swept`. More area means more of it, never the same thing stretched.
- **What breaks is a shape, not a picture.** Cracks and the pieces between them are drawn as flat facets, see `brokenFloor.ts`,
  each as bright as the light of the place falls on a surface that leans that way, see `LightMap.facing`.
- **A floor breaks by how strong the blow is,** and only under what touches it. With a plain weapon a slam leaves hairlines, and each
  doubling of its damage breaks more, see `getAttackStrength` and `getForce`. `tune floor.starts` and `tune floor.full` try other limits.
- **Marks stay and age where they were made.** Another hit in the same place makes one heavier rather than adding another.

## How we check

Show the user a first sample, photographed with the game's camera and light, before building a new
place at scale.

Judge models from the game's camera first, from above at three-quarters, and from the side second.
Briar's third round looked right from the side but still read as a box from above, which is how the
user plays.
