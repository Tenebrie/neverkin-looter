import { defineHigherBase } from '../defineHigherBase.ts';
import { ashSpear } from './ashSpear.ts';

export const boathookPike = defineHigherBase(ashSpear, {
    name: 'Boathook Pike',
    flavor: 'For keeping other boats at a distance. It never said whose.',
    image: {
        alt: 'A long boathook made into a pike, standing upright with the head at the top: a shaft of dark varnished wood with rings of white and red paint, and a heavy forged iron head with a long sharpened spike and a hook that curls back on one side, bolted on through iron straps.',
    },
    wornModel: { name: 'boathook', color: 0x8d949c, trim: 0x6a3f28 },
});
