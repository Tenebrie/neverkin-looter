import { defineItem } from '../defineItem.ts';

/** The share it pays of what a shop would. */
const PAYS = 0.8;

/** A piece of fence, and someone who buys what fell off a cart. */
export const theFence = defineItem({
    name: 'The Fence',
    wornOn: 'weapon',
    fills: 2,
    shape: ['#####', '#####', '#####'],
    // As a unique, among uniques.
    drop: 1,
    // The rails between the pickets, the pickets, and the ground under them.
    icon:
        'M3 18 L13 18 L13 25 L3 26 Z M27 18 L35 18 L35 25 L27 25 Z M49 18 L58 17 L58 24 L49 25 Z ' +
        'M72 17 L79 17 L79 24 L72 24 Z M93 17 L104 17 L103 24 L93 24 Z ' +
        'M8 41 L13 41 L13 48 L8 48 Z M27 41 L36 41 L36 48 L27 48 Z M50 41 L58 41 L58 48 L50 48 Z ' +
        'M72 41 L79 41 L79 48 L72 48 Z M93 41 L101 41 L100 48 L93 48 Z ' +
        'M14 12 L20 4 L26 12 L26 55 L14 55 Z M36 11 L41 3 L47 10 L49 55 L37 55 Z ' +
        'M59 24 L62 17 L65 22 L68 15 L71 24 L71 55 L59 55 Z M80 12 L86 4 L92 12 L92 55 L80 55 Z ' +
        'M106 10 L113 4 L117 13 L111 55 L99 55 Z ' +
        'M5 57 L28 57 L31 51 L34 57 L51 57 L54 50 L57 57 L73 57 L76 51 L78 57 L94 57 L96 51 L98 57 L115 57 ' +
        'L108 64 L92 66 L84 71 L66 67 L50 71 L34 66 L16 65 Z',
    theme: { hot: 0xfff0d8, main: 0xc79a5c, deep: 0x4a2e16 },
    image: {
        alt:
            'A short piece of an old garden fence, seen from the front and lying across the picture, wider than it is ' +
            'tall. Five crooked wooden pickets with pointed tops and flaking white paint are nailed to two rails of ' +
            'bare brown wood. The upper rail sticks out far to the left, worn smooth as a handle. The first picket ' +
            'is short and has lost all its paint. Rusty nails hold them, and a loose ' +
            'steel wire winds from picket to picket and ends in a curl. The feet of the pickets are still stuck in a ' +
            'long clump of torn-out brown earth with green grass on top, one small yellow dandelion, and thin roots ' +
            'hanging out below.',
        style: 'facetedFantasy',
        seed: { pc: 2 },
        size: 512,
    },
    wornModel: { name: 'fence', color: 0xc8c1b0, trim: 0x7a5a3c },
    weapon: {
        ...{ kind: 'maul', fights: 'melee', power: 'attack' },
        damage: { min: 18, max: 24 },
        speed: 0.7,
    },
    weakType: 'physical',
    effect: `Drop your loot off at The Fence to sell it at ${PAYS * 100}% of the price`,
    flavor: 'It fell off the back of a garden',
    hint: 'It knows a guy. It is that guy.',
    buys: { share: PAYS, action: 'Fences for' },
});
