import { defineWindingKey } from '../defineWindingKey.ts';

export const mirroredWindingKey = defineWindingKey({
    name: 'Mirrored Winding Key',
    effect: 'Turns an affix of your choice back into the previous one of its family, and rolls it again.',
    flavor: 'The same key, if you ask it. It only ever remembers yesterday.',
    image: {
        alt: 'A silver winding key of a clockwork toy, standing upright. Its handle is a wide butterfly shape with two round holes, on a short, thick, round stem. The silver is cold and bluish, with a dark tarnish in its corners.',
        style: 'facetedFantasy',
        seed: 3,
        size: 512,
    },
    // The one before, always.
    weigh: (steps, size) => (steps === size - 1 ? 1 : 0),
    drop: 4,
});
