import type { Theme } from '../../sim/theme.ts';
import { mixColors } from '../mixColors.ts';

/**
 * How much of its colour a type gives to cloth, by the name of the type and of its look, if not all of it. Nothing shines in
 * physical, and moonlight is nearly as pale as silk is, so that shows only as a breath of it.
 */
const TINTS: Readonly<Record<string, number>> = { physical: 0, astral: 0.5 };

/** Undefined for a type that dyes cloth through and through. Silk shimmers with all others. */
export const getClothTint = (type: string | undefined): number | undefined => TINTS[type ?? ''];

/** Cloth in its own colours, with some of those of what it deals. */
export const tintCloth = (own: Theme, type: Theme, share: number): Theme => ({
    hot: mixColors(own.hot, type.hot, share),
    main: mixColors(own.main, type.main, share),
    deep: mixColors(own.deep, type.deep, share),
});
