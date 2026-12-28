import { defineItem } from '../defineItem.ts';

/** Less chill than this, and nothing cracks. */
const LEAST = 10;
/** Kinetic damage for each stack of chill, on top of all that would still have burned. */
const PER_CHILL = 0.5;
const RADIUS = 2.5;

/** Hot tea on one side, ice on the other, and a crack down the middle that nobody mentions. */
export const thermos = defineItem({
    name: 'Thermos',
    wornOn: 'waist',
    shape: ['#', '#'],
    // As a unique, among uniques.
    drop: 1,
    wornModel: { name: 'flaskBelt', color: 0x84888c, trim: 0xb8ccd4 },
    icon: 'M7 2 L17 2 L17 7 L7 7 Z M5 9 L19 9 L19 45 Q12 47 5 45 Z M5 20 L19 20 L19 23 L5 23 Z',
    theme: { hot: 0xffffff, main: 0xe8f0f4, deep: 0xa8bccb },
    image: {
        alt:
            'An old steel vacuum flask standing upright, with its cup lid screwed on top. Dented and scratched, ' +
            'with a faded camping sticker and a long crack running down the middle. The left half is frosted ' +
            'over with ice crystals, and a wisp of steam rises from the warm right half.',
        style: 'facetedFantasy',
        seed: 30,
        size: 512,
    },
    stats: { armor: 1, coldResistance: 15 },
    types: { fire: 0.2, cold: 0.2 },
    effect: 'Hitting an enemy that is both [[Burning]] and [[Chilled]] ends both in an explosion. It deals the damage that Burning had left as kinetic damage, and more the colder they were.',
    flavor: 'Left on the windowsill of a mountain hut in the winter of 2077. Nobody has managed to open it since.',
    hint: 'Hot and cold at once. Best left closed.',
    react: {
        hit(ctx, { target }) {
            const [heat, cold] = [ctx.harmLeft(target, 'burning'), ctx.stacksOf(target, 'chilled')];
            if (heat <= 0 || cold < LEAST) return;
            ctx.take(target, 'burning');
            ctx.take(target, 'chilled');
            ctx.explode(target.position, RADIUS, heat + cold * PER_CHILL, { kinetic: 1 }, 'burst');
        },
    },
});
