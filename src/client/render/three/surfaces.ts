/**
 * The materials that our own kits can be made of, by the names that their scripts use: `surface="wood"` for a part in
 * Blender. `scripts/surfacePainting.ts` says what each looks like, and `npm run models:surfaces` paints them.
 */
export const SURFACES = ['wood', 'metal', 'canvas'] as const;
export type SurfaceName = (typeof SURFACES)[number];

/** Pixels in each direction. */
export const SURFACE_SIZE = 512;
/** Metres of a kit that one picture covers, before it starts over. */
export const SURFACE_METRES = 2;
/** What a white pixel multiplies the colour of a part with. Half as bright a pixel leaves it as it is. */
export const MOST_TINT = 2;

/** Where each picture is: its colours, and its relief, which is the normal in red and green and the roughness in blue. */
export const getSurfaceFiles = (name: SurfaceName) => ({
    color: `surfaces/${name}Color.png`,
    relief: `surfaces/${name}Relief.png`,
});
