import { shadeTheme } from './shadeTheme.ts';
import type { Shade } from './shadeTheme.ts';
import type { SkillCategory } from '../sim/api.ts';

/** Leaves, for all that Briar does. What costs sap has the colour of that instead, see `costsSap`. */
export const LEAF_THEME = { hot: 0xf0ffc0, main: 0x7ed957, deep: 0x1f5a24 } as const;

/** The parts of a skill's definition that say what Briar uses it for, and show it. */
export const forBriar = <Category extends SkillCategory>(
    category: Category,
    shade: Shade = {},
) => ({
    category,
    theme: shadeTheme(LEAF_THEME, shade),
});
