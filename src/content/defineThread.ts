import type { Rarity } from '../sim/api.ts';
import { findFirstLevel, getRarity, listAdditions } from '../sim/api.ts';
import { defineMemento } from './defineMemento.ts';
import { dropTable } from './dropTable.ts';

const SPOOL_ICON =
    'M4 2 L20 2 L20 6 L4 6 Z M6 7 L18 7 L18 9.4 L6 9.4 Z M6 10.6 L18 10.6 L18 13.4 L6 13.4 Z ' +
    'M6 14.6 L18 14.6 L18 17 L6 17 Z M4 18 L20 18 L20 22 L4 22 Z';

/** What players know each rarity by, and how to draw it. */
const COLOURS = {
    common: { name: 'White', drawn: 'clean white' },
    magic: { name: 'Blue', drawn: 'bright sky blue' },
    rare: { name: 'Yellow', drawn: 'bright lemon yellow' },
    legendary: { name: 'Orange', drawn: 'bright, light tangerine orange' },
} as const satisfies Record<Rarity, { name: string; drawn: string }>;

/**
 * Defines a memento that sews another affix onto items of one rarity, which may make them the next one. All
 * threads look the same but for their colour. They drop from when items of their rarity do by the way, which
 * the boss gives earlier.
 */
export const defineThread = ({
    on,
    worth,
    drop,
    flavor,
    seed,
}: {
    on: Rarity;
    worth: number;
    drop: number;
    flavor: string;
    /** Of its picture, once there is one. */
    seed?: number;
}) => {
    const { name, drawn } = COLOURS[on];
    return defineMemento(
        {
            name: `${name} Thread`,
            icon: SPOOL_ICON,
            effect: `Adds a random affix to a ${on} item.`,
            flavor,
            image: {
                alt: `A wooden spool of ${drawn} sewing thread, standing upright and seen straight from the front. It is short and wide, with thick round pale wooden ends at the top and the bottom, wound full of ${drawn} thread, with one loose end curling out to the right.`,
                ...(seed !== undefined && { style: 'facetedFantasy', seed }),
                size: 512,
            },
        },
        {
            picks: 'item',
            ...{ worth, drop, dropsFrom: findFirstLevel(dropTable, on) ?? 1, sound: 'gain' },
            plan: (content, item) => (getRarity(item) === on ? listAdditions(content, item) : []),
        },
    );
};
