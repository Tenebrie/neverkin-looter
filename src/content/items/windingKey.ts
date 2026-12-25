import { defineWindingKey } from '../defineWindingKey.ts';

export const windingKey = defineWindingKey({
    name: 'Winding Key',
    effect: 'Turns an affix of your choice into the next one of its family, and rolls it again.',
    flavor: 'Found in the back of something that has walked off since.',
    image: {
        alt: 'A brass winding key of a clockwork toy, standing upright. Its handle is a wide butterfly shape with two round holes, on a short, thick, round stem. The brass is polished and warm yellow.',
        style: 'facetedFantasy',
        seed: 1,
        size: 512,
    },
    // The next one, always.
    weigh: (steps) => (steps === 1 ? 1 : 0),
    drop: 4,
});
