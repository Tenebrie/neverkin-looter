import type { EntityDef, Item, ItemDef, Offer, Talk, TownspersonName } from '../../sim/api.ts';
import { getRarity, isUnique } from '../../sim/api.ts';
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

/** Nothing special about it. */
const isPlain = (def: ItemDef, item: Item) =>
    !def.memento && !isUnique(def) && getRarity(item) === 'common';
const isBelowRare = (def: ItemDef, item: Item) =>
    isPlain(def, item) || (!isUnique(def) && getRarity(item) === 'magic');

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
            drops: {
                takes: 'Look at that, it fell off someone.',
                scorns: (def, item) => !def.weapon && isPlain(def, item),
                complaints: [
                    'That’s not parts. That’s laundry.',
                    'Things fall off for a reason, you know.',
                ],
            },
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
            drops: {
                takes: 'If it’s on the ground, it’s compost.',
                scorns: ({ weapon }) => weapon !== undefined,
                complaints: [
                    'And what’s that supposed to grow into?',
                    'Mind the seedlings! Put that somewhere it can’t hurt anyone.',
                ],
            },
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
            drops: {
                takes: 'Ooh, an ancient relic! Still warm.',
                scorns: isBelowRare,
                complaints: [
                    'Do I look like a bin to you?',
                    'A genuine artefact! Of last Tuesday.',
                    'No, no, no. I deal in curiosities. I’m not even curious.',
                ],
            },
            showsOff: 'An ancient piece. Last worn by a great hero. Or by you, I forget.',
        },
    ),
    /** Works on the free deck of the barge in the south. */
    tailor: defineTownsperson(
        'tailor',
        'The tailor',
        'Arms up, let me look at you. Oh dear. No, no, it’s got character.',
        { offers: [{ label: 'The collection', opens: 'collection' }] },
    ),
    /** Runs Innsmouth, and would rather play cards. */
    bartender: defineTownsperson('bartender', 'The bartender', 'What’ll it be?', {
        smallTalk: [{ label: 'Fancy a round of Gwent?', opens: 'cards' }],
        offers: [trade('bartender')],
        drops: {
            takes: 'The tip jar’s over there, but thanks.',
            scorns: isPlain,
            complaints: ['I just mopped there.', 'That’s not a tip. That’s littering.'],
        },
        showsOff: 'Don’t look at me like that. You sold it. It’s mine, and I look fantastic.',
    }),
    /** Has a table outside Innsmouth, and has never once lost, or so they say. */
    gambler: defineTownsperson(
        'gambler',
        'The gambler',
        'Fair dice, honest table, and I never bluff. Two out of three, anyway.',
        {
            offers: [{ label: 'Feeling lucky?', opens: 'shop', shop: 'gambler' }],
            drops: {
                takes: 'You dropped, I called. House rules.',
                scorns: isPlain,
                complaints: [
                    'Is that your whole stake? I’m embarrassed for both of us.',
                    'I’ll fold.',
                ],
            },
            showsOff: 'Won it off some poor soul. Lovely fit. Care to lose the rest?',
        },
    ),
    /** Looks after the conduit, whose controls are next to what she says. */
    technician: defineTownsperson(
        'technician',
        'The technician',
        'It hums. That’s good. If it stops humming, run.',
        {
            smallTalk: [
                {
                    label: 'How does it work?',
                    answers: 'It makes a hole to somewhere worse. You go in, I put the kettle on.',
                },
                {
                    label: 'Is it safe?',
                    // The user's lines.
                    answers: {
                        monday: 'Well, nobody got permanently injured this week!',
                        tuesday: 'Safe enough. No casualties since we started this shift.',
                        wednesday: 'More or less. Depends on your definition of ‘safe’.',
                        thursday: 'Maybe it is, maybe it’s not. Are you going in or nah?',
                        friday: 'What, don’t you like the danger?',
                        saturday:
                            'Look. Ivera wouldn’t have called you here if it was a walk in the park. Stop complaining.',
                        sunday: 'Uh? I’m on a break today, ask me tomorrow.',
                    },
                },
                {
                    label: 'What does the duck say?',
                    answers: 'That it’s fine. The duck’s never been down there.',
                },
            ],
        },
    ),
} satisfies Partial<Record<TownspersonName, EntityDef>>;
