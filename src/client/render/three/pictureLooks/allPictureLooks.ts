import type { WornLook } from '../../../../sim/vfx.ts';
import type { LookName } from '../../../pictureLook.ts';
import { glass, paint, stitched } from './craftedLooks.ts';
import { film, gouache, moonlit, velvet } from './everydayLooks.ts';
import type { PictureLook } from './lookTools.ts';
import { deep, fried, heat, noir, underwater } from './momentLooks.ts';
import { blueprint, ink, print, rampage, woodcut } from './printedLooks.ts';
import { handheld, pixel } from './retroLooks.ts';

/**
 * Looks that the whole picture can have, drawn over it once it is finished. The interface isn't part of the picture, so it
 * stays as sharp as it is. The game knows them by name, see `pictureLook.ts`.
 */
export const PICTURE_LOOKS: Readonly<Record<LookName, PictureLook>> = {
    ...{ film, velvet, moonlit, gouache },
    ...{ pixel, handheld, fried, ink, print, rampage, woodcut, blueprint },
    ...{ paint, glass, stitched, noir, deep, heat },
};

/** Those that something worn brings for as long as it is on, see `WornVfx.look`. */
export const WORN_LOOKS: Readonly<Record<WornLook, PictureLook>> = { underwater };
