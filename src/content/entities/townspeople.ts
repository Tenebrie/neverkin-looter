import type { EntityDef, TownspersonName } from '../../sim/api.ts';
import { TOWN_SCALE } from '../townScale.ts';

/** Someone who works in the town. Most are only there to be seen for now, see TASK-52. */
const defineTownsperson = (who: TownspersonName, does: EntityDef = {}): EntityDef => ({
    model: { name: 'townsperson', who, color: 0xffffff },
    solid: 0.4,
    ...does,
});

/** The people of Slackwater Row, whose places are in `docs/slackwaterRow.md`. */
export const townspeople = {
    /** Keeps the left-luggage office. */
    clerk: defineTownsperson('clerk'),
    /** Works at the bench in the yard. */
    mechanic: defineTownsperson('mechanic'),
    /** Runs the food stall in the market. */
    cook: defineTownsperson('cook'),
    /** Sells salvaged parts in the market. */
    partsDealer: defineTownsperson('partsDealer'),
    /** Sells greens in the market. */
    gardener: defineTownsperson('gardener'),
    /** Deals in small odd things, in the corner of the yard. */
    curioDealer: defineTownsperson('curioDealer'),
    /** Works on the free deck of the barge in the south. */
    tailor: defineTownsperson('tailor'),
    /** Runs Innsmouth, and would rather play cards. */
    bartender: defineTownsperson('bartender', {
        // Across the bar.
        reach: 3.2 * TOWN_SCALE,
        prompt: () => 'Fancy a round of Gwent?',
        interact: { opens: 'cards' },
    }),
    /** Looks after the conduit. */
    technician: defineTownsperson('technician'),
} satisfies Partial<Record<TownspersonName, EntityDef>>;
