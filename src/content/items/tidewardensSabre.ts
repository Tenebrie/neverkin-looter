import { defineHigherBase } from '../defineHigherBase.ts';
import { harbourCutlass } from './harbourCutlass.ts';

export const tidewardensSabre = defineHigherBase(harbourCutlass, {
    name: 'Tidewarden’s Sabre',
    flavor: 'The wardens kept the tide out for forty years. Then they were told to stop.',
    image: {
        alt: "A long naval officer's sabre, evenly lit from the front, upright with the point at the top: a slender, clearly curved blade of bright, polished sea-blue steel with a silver edge, etched with waves, a gilded knuckle guard gone green in the corners, and a grip of black ray skin bound with gold wire.",
        style: 'facetedFantasy',
        seed: 8,
        size: 512,
    },
    wornModel: { name: 'sabre', color: 0x8fa3b8, trim: 0xc49a45 },
});
