import type { EntityDef, Offer, Talk, TownspersonName } from '../../sim/api.ts';
import { TOWN_SCALE } from '../townScale.ts';

/** Someone who works in the town, and can be talked to. What they do comes with TASK-52. */
const defineTownsperson = (
    who: TownspersonName,
    name: string,
    greeting: string,
    offers: readonly Offer[] = [],
) =>
    ({
        model: { name: 'townsperson', who, color: 0xffffff },
        solid: 0.4,
        // Across a counter.
        reach: 3.2 * TOWN_SCALE,
        interact: { name, greeting, offers } satisfies Talk,
    }) satisfies EntityDef;

/** There are no shops yet. Here is where all of them open once there are. */
const trade: Offer = {
    label: 'Buy & Sell',
    answers: 'I would, but the boat with the stock is late. It’s always late.',
};

/** The people of Slackwater Row, whose places are in `docs/slackwaterRow.md`. */
export const townspeople = {
    /** Keeps the left-luggage office. */
    clerk: defineTownsperson(
        'clerk',
        'The clerk',
        'If you lost it, it’s in a locker. If it’s not, it’s in the canal.',
        [{ label: 'Open my locker', opens: 'locker' }],
    ),
    /** Works at the bench in the yard. */
    mechanic: defineTownsperson(
        'mechanic',
        'The mechanic',
        'Mind the sparks. And the puddle. Mostly where they meet.',
    ),
    /** Runs the food stall in the market. */
    cook: defineTownsperson('cook', 'The cook', 'Soup’s on. Don’t ask it any questions.'),
    /** Sells salvaged parts in the market. */
    partsDealer: defineTownsperson(
        'partsDealer',
        'The parts dealer',
        'Everything here fell off something. Nobody’s come back for it.',
        [trade],
    ),
    /** Sells greens in the market. */
    gardener: defineTownsperson(
        'gardener',
        'The gardener',
        'They only bite if you’re rude to them.',
        [trade],
    ),
    /** Deals in small odd things, in the corner of the yard. */
    curioDealer: defineTownsperson(
        'curioDealer',
        'The curio dealer',
        'Don’t touch that one. Or that one. This one’s fine. Probably.',
        [trade],
    ),
    /** Works on the free deck of the barge in the south. */
    tailor: defineTownsperson(
        'tailor',
        'The tailor',
        'Arms up, let me look at you. Oh dear. No, no, it’s got character.',
    ),
    /** Runs Innsmouth, and would rather play cards. */
    bartender: defineTownsperson('bartender', 'The bartender', 'What’ll it be?', [
        { label: 'Fancy a round of Gwent?', opens: 'cards' },
        trade,
    ]),
    /** Looks after the conduit. */
    technician: defineTownsperson(
        'technician',
        'The technician',
        'It hums. That’s good. If it stops humming, run.',
    ),
} satisfies Partial<Record<TownspersonName, EntityDef>>;
