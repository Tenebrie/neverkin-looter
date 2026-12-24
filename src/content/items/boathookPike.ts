import { defineHigherBase } from '../defineHigherBase.ts';
import { ashSpear } from './ashSpear.ts';

export const boathookPike = defineHigherBase(ashSpear, {
    name: 'Boathook Pike',
    flavor: 'For keeping other boats at a distance. It never said whose.',
    image: {
        alt: 'A long, slender boathook made into a pike, standing upright with the head at the top: a thin, straight shaft of dark varnished wood with rings of white and red paint, and a narrow forged iron head, a long, straight, sharp spike pointing up, with one small hook at its base that curls down close beside the shaft, bolted on through iron straps.',
        style: 'facetedFantasy',
        seed: 4,
        size: 512,
    },
    wornModel: { name: 'boathook', color: 0x8d949c, trim: 0x6a3f28 },
});
