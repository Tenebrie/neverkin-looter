import type { EntityDef } from '../../sim/api.ts';
import type { LootRankName } from '../dropTable.ts';

// What a side room is worth going to. Green stands out from the amber and blue of the lamps that show
// the ways.
const theme = { hot: 0xeafff0, main: 0x5ae08a, deep: 0x125a38 };
const solid = 0.8;

/** Stands in the middle of every side room. Whoever opens it does so for everyone in the rift. */
export const sideChest: EntityDef = {
    model: {
        name: 'file',
        file: 'harbour/harbourChest',
        color: theme.main,
        tintsGlow: true,
        light: { color: theme.main, intensity: 14, range: 7 },
    },
    sound: 'chest',
    vfx: { use: { style: 'nova', theme, radius: 3 } },
    solid,
    reach: 2.4,
    prompt: () => 'Open the chest',
    isPlain: true,
    interact(ctx) {
        ctx.dropLoot('sideChest' satisfies LootRankName);
        ctx.replaceWith('openedSideChest');
    },
};

/** What it leaves: the same chest, open and empty. */
export const openedSideChest: EntityDef = {
    model: {
        name: 'file',
        file: 'harbour/harbourChestOpen',
        color: theme.main,
    },
    solid,
};
