import type { BuffDef, ItemContext } from '../../sim/api.ts';
import { defineItem } from '../defineItem.ts';

/** This many nails hold anyone. */
const ENOUGH = 5;
/** How far the nails of the dead fly. */
const REACH = 4;

export const nailed: BuffDef = {
    name: 'Nailed',
    icon: 'M7 1.5 L17 1.5 L17 4.5 L13.6 4.5 L13.6 17 L12 22.5 L10.4 17 L10.4 4.5 L7 4.5 Z',
    description: `Has nails stuck in them. The ${ENOUGH}th leaves them [[Immobilized]].`,
    theme: { hot: 0xffffff, main: 0xc3ccd4, deep: 0x39444e },
    seconds: 8,
    maxStacks: ENOUGH,
    vfx: { mark: 'spears', full: ENOUGH },
};

type Target = Parameters<ItemContext['give']>[0];

function nail(ctx: ItemContext, target: Target): void {
    ctx.give(target, 'nailed');
    if (ctx.stacksOf(target, 'nailed') < ENOUGH) return;
    ctx.take(target, 'nailed');
    ctx.give(target, 'immobilized');
    ctx.show(target.position, 1, 'kinetic', 'burst');
}

/** The Nail Gun with a shelf on top. It was easier than putting one up. */
export const shelfDefense = defineItem({
    name: 'Shelf Defense',
    wornOn: 'weapon',
    shape: ['##', '##'],
    // As a unique, among uniques.
    drop: 1,
    wornModel: { name: 'handgun', color: 0x8a5a34, trim: 0x3f7a52 },
    icon:
        'M2 2 L46 2 L46 6 L2 6 Z M8 6 L12 6 L12 10 L8 10 Z M28 6 L32 6 L32 10 L28 10 Z ' +
        'M4 10 L36 10 L36 14 L44 14 L44 20 L36 20 L36 24 L20 24 L20 44 L8 44 L8 24 L4 24 Z',
    image: {
        alt: 'A battered nail gun seen from the side, the short blunt muzzle pointing right and the grip pointing down. A short plank of warm brown wood is screwed on top of it with two small brass brackets, as a little shelf, and on the shelf stands one small green cactus in a terracotta pot. The body of the nail gun is dark green metal with worn edges, with a slanted magazine full of long steel nails.',
        style: 'facetedFantasy',
        // Drawn on the user's PC, where a seed gives another picture than here.
        seed: 2,
        size: 512,
    },
    weapon: {
        ...{ kind: 'handgun', fights: 'ranged', power: 'attack' },
        damage: { min: 6, max: 9 },
        speed: 1.25,
    },
    weakType: 'kinetic',
    stats: { haste: 5 },
    effect: `Your hits leave a nail in the enemy, and the ${ENOUGH}th one nails them to the floor: they are [[Immobilized]]. When an enemy dies, their nails fly into the others around them.`,
    flavor: 'Holds shelves up and visitors off.',
    hint: 'Home improvement, for unwanted guests.',
    react: {
        hit(ctx, { target }) {
            if (target.health > 0) nail(ctx, target);
        },
        kill(ctx, { target, had }) {
            const loose = had['nailed']?.stacks ?? 0;
            const others = ctx.opponentsNear(target.position, REACH);
            if (loose === 0 || others.length === 0) return;
            ctx.show(target.position, 1.4, 'kinetic', 'burst');
            for (let i = 0; i < loose; i++) nail(ctx, others[i % others.length]!);
        },
    },
});
