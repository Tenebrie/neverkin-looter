import type { MementoDef } from '../../sim/api.ts';
import { getRollShare, rollAt } from '../../sim/api.ts';
import { defineMemento } from '../defineMemento.ts';

/** All others roll as well as the chosen one did, for better or worse. */
const plan: Extract<MementoDef, { picks: 'affix' }>['plan'] = (content, item, affix) => {
    const share = getRollShare(content, item, affix);
    const { affixes = [] } = item;
    if (share === undefined) return [];
    const levelled = affixes.map((one) =>
        one === affix ? one : rollAt(content, item, one, share),
    );
    const isLevel = levelled.every((one, index) => one === affixes[index]);
    return isLevel ? [] : [{ weight: 1, affixes: levelled }];
};

export const spiritLevel = defineMemento(
    {
        name: 'Spirit Level',
        icon: 'M1 7 L23 7 L23 17 L1 17 Z M7 9.5 L17 9.5 L17 14.5 L7 14.5 Z M10.5 10.5 L13.5 10.5 L13.5 13.5 L10.5 13.5 Z',
        effect: 'Copies how well an affix of your choice rolled to all others. If it has its highest value, so do they. If it has its lowest, so do they.',
        flavor: 'It was made to keep shelves straight. The Bloom read the name, and took it at its word.',
        image: {
            alt: 'A short, thick bubble spirit level, the tool of a carpenter, lying slightly tilted: a chunky bright yellow bar with a big glass vial in its middle, full of glowing green liquid with one round air bubble.',
            style: 'facetedFantasy',
            seed: 3,
            size: 512,
        },
    },
    { picks: 'affix', drop: 1, sound: 'gain', plan },
);
