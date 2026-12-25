import { defineAffixAdder } from '../defineAffixAdder.ts';

export const participationTrophy = defineAffixAdder({
    name: 'Participation Trophy',
    icon:
        'M7 2 L17 2 L17 9 Q17 14 12 14 Q7 14 7 9 Z M11 14 L13 14 L13 18 L11 18 Z M7 18 L17 18 L17 22 L7 22 Z ' +
        'M2 4 L6 4 L6 6 L4 6 Q4 9 6.5 10 L7 12 Q2 11 2 4 Z M22 4 L18 4 L18 6 L20 6 Q20 9 17.5 10 L17 12 Q22 11 22 4 Z',
    effect: 'Adds a random affix to a rare item. The fifth one makes it legendary.',
    flavor: 'The Bloom has never seen anyone lose. It thinks that this is what they are for.',
    image: {
        alt: 'A small, cheap golden plastic trophy cup with two big round handles, on a square black base. The gold paint is shiny and a little worn at the edges, and the cup leans slightly to one side.',
        style: 'facetedFantasy',
        seed: 2,
        size: 512,
    },
    on: 'rare',
    drop: 2,
});
