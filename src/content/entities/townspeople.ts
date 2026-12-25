import type { EntityDef, Offer, Talk, TownspersonName } from '../../sim/api.ts';
import { TOWN_SCALE } from '../townScale.ts';
import type { ShopName } from '../tradeTable.ts';

/** Someone who works in the town, and can be talked to. What some of them do comes with TASK-52. */
const defineTownsperson = (
    who: TownspersonName,
    name: string,
    greeting: string,
    { offers = [], ...rest }: Partial<Omit<Talk, 'name' | 'greeting'>> = {},
) =>
    ({
        model: { name: 'townsperson', who, color: 0xffffff },
        solid: 0.4,
        // Across a counter.
        reach: 3.2 * TOWN_SCALE,
        interact: {
            name,
            greeting,
            offers,
            ...rest,
        } satisfies Talk,
    }) satisfies EntityDef;

const trade = (shop: ShopName): Offer => ({ label: 'Buy & Sell', opens: 'shop', shop });

/** The people of Slackwater Row, whose places are in `docs/slackwaterRow.md`. */
export const townspeople = {
    /** Keeps the left-luggage office. */
    clerk: defineTownsperson(
        'clerk',
        'The clerk',
        'If you lost it, it’s in a locker. If it’s not, it’s in the canal.',
        { offers: [{ label: 'Open my locker', opens: 'locker' }] },
    ),
    /** Works at the bench in the yard. */
    mechanic: defineTownsperson(
        'mechanic',
        'The mechanic',
        'Mind the sparks. And the puddle. Mostly where they meet.',
    ),
    /** Runs the food stall in the market. */
    cook: defineTownsperson('cook', 'The cook', 'Soup’s on. Don’t ask it any questions.'),
    /** Sells salvaged parts in the market, for hitting things with. */
    partsDealer: defineTownsperson(
        'partsDealer',
        'The parts dealer',
        'Everything here fell off something. Nobody’s come back for it.',
        {
            offers: [trade('partsDealer')],
            grabs: 'Look at that, it fell off someone.',
            showsOff: 'What, this? Fell off someone. You wouldn’t know them.',
        },
    ),
    /** Sells greens in the market, and clothes to grow them in. */
    gardener: defineTownsperson(
        'gardener',
        'The gardener',
        'They only bite if you’re rude to them.',
        {
            offers: [trade('gardener')],
            grabs: 'If it’s on the ground, it’s compost.',
            showsOff: 'I had to let it out for the roots. It’s happier now.',
        },
    ),
    /** Deals in small odd things, in the corner of the yard. */
    curioDealer: defineTownsperson(
        'curioDealer',
        'The curio dealer',
        'Don’t touch that one. Or that one. This one’s fine. Probably.',
        {
            offers: [trade('curioDealer')],
            grabs: 'Ooh, an ancient relic! Still warm.',
            showsOff: 'An ancient piece. Last worn by a great hero. Or by you, I forget.',
        },
    ),
    /** Works on the free deck of the barge in the south. */
    tailor: defineTownsperson(
        'tailor',
        'The tailor',
        'Arms up, let me look at you. Oh dear. No, no, it’s got character.',
    ),
    /** Runs Innsmouth, and would rather play cards. */
    bartender: defineTownsperson('bartender', 'The bartender', 'What’ll it be?', {
        smallTalk: [{ label: 'Fancy a round of Gwent?', opens: 'cards' }],
        offers: [trade('bartender')],
        grabs: 'The tip jar’s over there, but thanks.',
        showsOff: 'Don’t look at me like that. You sold it. It’s mine, and I look fantastic.',
    }),
    /** Has a table outside Innsmouth, and has never once lost, or so they say. */
    gambler: defineTownsperson(
        'gambler',
        'The gambler',
        'Fair dice, honest table, and I never bluff. Two out of three, anyway.',
        {
            offers: [{ label: 'Feeling lucky?', opens: 'shop', shop: 'gambler' }],
            grabs: 'You dropped, I called. House rules.',
            showsOff: 'Won it off some poor soul. Lovely fit. Care to lose the rest?',
        },
    ),
    /** Looks after the conduit. */
    technician: defineTownsperson(
        'technician',
        'The technician',
        'It hums. That’s good. If it stops humming, run.',
    ),
} satisfies Partial<Record<TownspersonName, EntityDef>>;
