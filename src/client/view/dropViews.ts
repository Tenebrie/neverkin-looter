import type { Rarity } from '../../sim/affixes.ts';
import { getRarity } from '../../sim/affixes.ts';
import { TICK_RATE } from '../../sim/config.ts';
import type { ItemDrop } from '../../sim/loot.ts';
import type { Theme } from '../../sim/theme.ts';
import type { DropView, EffectView } from '../render/renderer.ts';
import { DROP_SECONDS, EFFECT_SECONDS } from '../render/renderer.ts';

/** The colours of the rarities, as the page's `--common` and the others are. */
export const RARITY_COLORS: Readonly<Record<Rarity, number>> = {
    common: 0xf2f0ea,
    magic: 0x7fa6ff,
    rare: 0xffe066,
    legendary: 0xff9440,
};

/** Rarities that get a beam of light, so that they are seen from afar. */
const BEAMS: ReadonlySet<Rarity> = new Set(['rare', 'legendary']);

/** What a legendary landing looks like. */
const WINDFALL: Theme = { hot: 0xffe8c0, main: RARITY_COLORS.legendary, deep: 0x8a3008 };

/**
 * Items on the ground, and how long ago each dropped, with the flourish of a legendary that has just
 * landed. The server's tick only moves in steps, so the age goes on smoothly from when each was first
 * seen.
 */
export function createDropViews() {
    /** By drop id: its age when first seen, and the view time then, in seconds. */
    let seen = new Map<number, { age: number; at: number }>();
    return (
        drops: readonly ItemDrop[],
        tick: number,
        time: number,
    ): { drops: DropView[]; effects: EffectView[] } => {
        const next = new Map<number, { age: number; at: number }>();
        const effects: EffectView[] = [];
        const views = drops.map(({ id, item, position, from, droppedAt }): DropView => {
            const first = seen.get(id) ?? {
                age: Math.max(0, (tick - droppedAt) / TICK_RATE),
                at: time,
            };
            next.set(id, first);
            const age = first.age + time - first.at;
            const rarity = getRarity(item);
            const landed = (age - DROP_SECONDS) / EFFECT_SECONDS.windfall;
            if (rarity === 'legendary' && landed >= 0 && landed < 1) {
                effects.push({
                    // Drop ids are item ids, and other effects count up from 1.
                    id: -id,
                    style: 'windfall',
                    theme: WINDFALL,
                    position,
                    facing: 0,
                    radius: 1.3,
                    arc: Math.PI * 2,
                    progress: landed,
                });
            }
            return {
                id,
                position,
                from,
                age,
                color: RARITY_COLORS[rarity],
                hasBeam: BEAMS.has(rarity),
            };
        });
        seen = next;
        return { drops: views, effects };
    };
}
