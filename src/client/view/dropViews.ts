import type { Rarity } from '../../sim/affixes.ts';
import { getRarity, isUnique } from '../../sim/affixes.ts';
import { TICK_RATE } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { getItemDef } from '../../sim/items.ts';
import type { ItemDrop } from '../../sim/loot.ts';
import type { Theme } from '../../sim/theme.ts';
import type { DropShine, DropView, EffectView } from '../render/renderer.ts';
import { DROP_SECONDS, EFFECT_SECONDS } from '../render/renderer.ts';

/** The colours of the rarities, as the page's `--common` and the others are. */
export const RARITY_COLORS: Readonly<Record<Rarity, number>> = {
    common: 0xf2f0ea,
    magic: 0x7fa6ff,
    rare: 0xffe066,
    legendary: 0xff9440,
};

/** The colour of uniques, whatever their rarity, as the page's `--unique` is. */
export const UNIQUE_COLOR = 0x6fe0b4;
/** What a unique landing or being discovered looks like. */
export const UNIQUE_THEME: Theme = { hot: 0xe0fff2, main: UNIQUE_COLOR, deep: 0x0e5a46 };

/** The colours of a burst for something of a rarity, or for a unique. */
export function getRarityTheme(rarity: Rarity | 'unique'): Theme {
    if (rarity === 'unique') return UNIQUE_THEME;
    if (rarity === 'legendary') return WINDFALL;
    const main = RARITY_COLORS[rarity];
    // Half as bright, channel by channel.
    return { hot: 0xffffff, main, deep: (main >> 1) & 0x7f7f7f };
}

/** The better something is, the more light stands over it, so that it is seen from afar. */
const SHINES: Readonly<Record<Rarity, DropShine>> = { common: 0, magic: 1, rare: 2, legendary: 3 };

/** What a legendary landing looks like. */
const WINDFALL: Theme = { hot: 0xffe8c0, main: RARITY_COLORS.legendary, deep: 0x8a3008 };

/** Whether it is a unique, which an unidentified drop is too. */
export const isUniqueDrop = (content: Content, { item, unidentified }: ItemDrop): boolean =>
    unidentified !== undefined || isUnique(getItemDef(content, item.kind));

/**
 * Items on the ground, and how long ago each dropped, with the flourish of a legendary or a unique that has just
 * landed. `time` is in ticks, and is what everyone is shown at, which is a little in the past: nothing falls out
 * of a monster that is still seen standing. Paused, that moment never comes, so everything is there at once.
 */
export function describeDrops(
    content: Content,
    drops: readonly ItemDrop[],
    time: number,
    isPaused = false,
): { drops: DropView[]; effects: EffectView[] } {
    const effects: EffectView[] = [];
    const views = drops.flatMap((drop): DropView[] => {
        const { id, item, position, from, droppedAt } = drop;
        const since = (time - droppedAt) / TICK_RATE;
        if (since < 0 && !isPaused) return [];
        const age = since < 0 ? DROP_SECONDS : since;
        const rarity = getRarity(item);
        const unique = isUniqueDrop(content, drop);
        const landed = (age - DROP_SECONDS) / EFFECT_SECONDS.windfall;
        if ((unique || rarity === 'legendary') && landed >= 0 && landed < 1) {
            effects.push({
                // Drop ids are item ids, and other effects count up from 1.
                id: -id,
                style: 'windfall',
                theme: unique ? UNIQUE_THEME : WINDFALL,
                position,
                facing: 0,
                radius: 1.3,
                arc: Math.PI * 2,
                progress: landed,
            });
        }
        return [
            {
                ...{ id, position, from, age },
                color: unique ? UNIQUE_COLOR : RARITY_COLORS[rarity],
                shine: unique ? 3 : SHINES[rarity],
            },
        ];
    });
    return { drops: views, effects };
}
