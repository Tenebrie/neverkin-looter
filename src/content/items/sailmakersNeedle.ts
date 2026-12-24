import { defineHigherBase } from '../defineHigherBase.ts';
import { silverNeedle } from './silverNeedle.ts';

export const sailmakersNeedle = defineHigherBase(silverNeedle, {
    name: 'Sailmaker’s Needle',
    flavor: 'It has been through canvas, leather and one bosun.',
    wornModel: { name: 'sailmakersNeedle', color: 0x3a4a5e, trim: 0x8c2420 },
    image: {
        alt: "A huge sailmaker's needle standing upright with its point at the bottom and its eye at the top: a thick, three-sided blade of dark blued steel with bright ground edges, slightly curved, a brass-lined eye, and a heavy tarred red cord threaded through it and wound tightly around the upper half.",
        style: 'facetedFantasy',
        seed: 1,
        size: 512,
    },
});
