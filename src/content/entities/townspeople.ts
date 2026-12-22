import type { EntityDef, TownspersonName } from '../../sim/api.ts';

/** Someone who works in the town. For now they are only there to be seen, see TASK-52. */
const defineTownsperson = (who: TownspersonName): EntityDef => ({
    model: { name: 'townsperson', who, color: 0xffffff },
    solid: 0.4,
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
    /** Runs Innsmouth. */
    bartender: defineTownsperson('bartender'),
    /** Looks after the conduit. */
    technician: defineTownsperson('technician'),
} satisfies Partial<Record<TownspersonName, EntityDef>>;
