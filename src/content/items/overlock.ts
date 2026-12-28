import type { BuffDef } from '../../sim/api.ts';
import { defineItem } from '../defineItem.ts';
import { HIGHER_LEVELS } from '../defineHigherBase.ts';
import { words } from '../gameWords.ts';

/** Attack speed for each swing that hits, in percent, and how many of them count at once. */
const PER_SWING = 5;
const MOST = 30;

/** The attack speed that the swings of the last moments add up to. Everyone sees it. */
export const overlocked: BuffDef = {
    name: 'Overlocked',
    description: `Attack speed from each attack that hit [[recently]], in percent`,
    icon: 'M3 2 L7 2 L7 14 L5 22 L3 14 Z M10 4 L21 4 L21 7 L10 7 Z M10 10.5 L18 10.5 L18 13.5 L10 13.5 Z M10 17 L15 17 L15 20 L10 20 Z',
    theme: { hot: 0xffe6de, main: 0xf0402c, deep: 0x5a0d0a },
    seconds: words.recently,
    lastsRecently: true,
    // A stack for each percent.
    maxStacks: PER_SWING * MOST,
    stacksEndAlone: true,
    // Whoever holds it and the needle itself glow red like its thread, the more the faster they are.
    vfx: { glows: true, full: PER_SWING * MOST },
    stats: { weaponSpeed: 0.01 },
};

/** The needle of a sailmaker's sewing machine, which was built to go faster and faster. */
export const overlock = defineItem({
    name: 'Overlock',
    wornOn: 'weapon',
    shape: ['#', '#', '#'],
    // As a unique, among uniques.
    drop: 1,
    dropLevels: HIGHER_LEVELS,
    icon:
        'M11 46 L11 10 L12 3 L13 10 L13 46 Q17 46 19 49 L19 52 L5 52 L5 49 Q7 46 11 46 Z ' +
        'M10 52 L14 52 L14 66 L15 66 L15 69 L9 69 L9 66 L10 66 Z',
    theme: { hot: 0xffe6de, main: 0xf0402c, deep: 0x5a0d0a },
    image: {
        alt:
            'A slender rapier standing upright with the point at the top. Its blade is one very long, thin, round, ' +
            'polished steel sewing machine needle with an eye near the point. A thick, bright red thread runs ' +
            'through the eye, winds around the blade in a few wide, loose loops and trails off beside it in a ' +
            'long curl. Its guard is made of the round black hand wheel and the small curled brass thread guides ' +
            'of an old sewing machine, and its straight grip is wrapped tightly in the same red thread.',
        style: 'facetedFantasy',
        seed: 6,
        size: 512,
    },
    wornModel: { name: 'overlock', color: 0xd4dae2, trim: 0xe03424 },
    weapon: {
        ...{ kind: 'rapier', fights: 'melee', power: 'attack' },
        damage: { min: 8, max: 10 },
        speed: 1.2,
    },
    tags: ['singleWielding'],
    weakType: 'physical',
    effect: `Swashbuckling: gain +${PER_SWING}% attack speed for each attack that hit [[recently]], up to +${PER_SWING * MOST}%`,
    flavor: '“SHAW!”',
    hint: 'It only gets faster. Keep up.',
    needs: ({ isSingleWielding }) => isSingleWielding,
    ownBuffs: ['overlocked'],
    react: {
        swing: (ctx) => ctx.give(ctx.self, 'overlocked', PER_SWING),
    },
});
