import { defineActor } from '../defineActor.ts';
import { quillRat } from './quillRat.ts';

/** A quill rat with more spines than it knows what to do with: it shakes loose a whole fan of them. */
export const flurryRat = defineActor({
    ...quillRat,
    name: 'Flurry Rat',
    model: {
        name: 'rat',
        color: 0xb98cff,
        height: 1.1,
        length: 1.7,
        fur: 0x7c6a86,
        growth: 1.35,
        growthKind: 'quills',
    },
    maxHealth: 75,
    skills: ['quillVolley'],
});
