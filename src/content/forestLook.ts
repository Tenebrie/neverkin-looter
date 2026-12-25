import type { SkillCategory, Theme } from '../sim/api.ts';
import { SAP_THEME } from './treeSap.ts';

/** Briar's colours, one for each category of skills, so that a look at the bar tells what does what. */
export const FOREST_THEMES = {
    // Leaves.
    basic: { hot: 0xf0ffc0, main: 0x7ed957, deep: 0x1f5a24 },
    // These cost sap.
    secondary: SAP_THEME,
    // Rust, as leaves turn. Away from the orange of fire.
    offense: { hot: 0xffe2a8, main: 0xe07a4a, deep: 0x5e2412 },
    // Spruce. Away from the pale mint of Life.
    support: { hot: 0xd8ffec, main: 0x62d3a4, deep: 0x17503c },
    // Birch bark.
    movement: { hot: 0xfffbe6, main: 0xe6dcae, deep: 0x5a5230 },
    // Heather.
    utility: { hot: 0xf4e8ff, main: 0xb9a0d8, deep: 0x44305e },
} as const satisfies Record<SkillCategory, Theme>;

/** The parts of a skill's definition that say what Briar uses it for, and show it. */
export const forBriar = <Category extends SkillCategory>(category: Category) => ({
    category,
    theme: FOREST_THEMES[category],
});
