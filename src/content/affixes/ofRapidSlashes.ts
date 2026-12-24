import type { AffixContext, AffixState, BuffDef } from '../../sim/api.ts';
import { defineAffix } from '../defineAffix.ts';
import { RECENTLY } from '../gameWords.ts';

/** The attack speed that the hits of the last moments add up to. Everyone sees it. */
export const rapidSlashes: BuffDef = {
    name: 'Rapid Slashes',
    description: `Attack speed from every hit you made in the last ${RECENTLY} s, in percent.`,
    icon: 'M2 7 L15 2 L6 9 Z M4 14 L22 5 L9 16 Z M8 21 L23 12 L13 22 Z',
    theme: { hot: 0xf4fbff, main: 0x9fd8ff, deep: 0x1c4a78 },
    // No limit on purpose. What limits it is that nobody can use a skill more than once a tick.
    maxStacks: Infinity,
    showsAmount: true,
    vfx: { glows: true, full: 300 },
    // A stack for each percent.
    stats: { weaponSpeed: 0.01 },
};

/** The hits of the last moments: when, and how many at once. */
type Slashes = AffixState & { hits: readonly (readonly [at: number, count: number])[] };

/** Forgets hits that are too long ago, and lets the buff follow. */
function follow({ state, now, value, wearer, ...ctx }: AffixContext<Slashes>): void {
    // A world that started over has its time start over too.
    const isRecent = ([at]: Slashes['hits'][number]) => now >= at && now - at < RECENTLY;
    if (!state.hits.every(isRecent)) state.hits = state.hits.filter(isRecent);
    const speed = Math.round(value * state.hits.reduce((sum, [, count]) => sum + count, 0));
    const missing = speed - ctx.stacksOf(wearer, 'rapidSlashes');
    if (missing > 0) ctx.give(wearer, 'rapidSlashes', missing);
    else if (missing < 0) ctx.take(wearer, 'rapidSlashes', -missing);
}

/** Rhythm: rewards hitting without a pause, and many at once. Values are in percent. */
export const ofRapidSlashes = defineAffix<Slashes>({
    name: 'of Rapid Slashes',
    kind: 'suffix',
    family: 'rapidSlashes',
    // Tamed, it is what Overlock does. Swords that have it go on as they were.
    shelved: true,
    rollsOn: { weapon: ['singleWielding'] },
    tiers: [
        { level: 1, min: 1, max: 2 },
        { level: 6, min: 2, max: 3 },
        { level: 11, min: 3, max: 5 },
    ],
    needs: ({ isSingleWielding }) => isSingleWielding,
    describe: (value) =>
        `Swashbuckling: Gain +${value}% attack speed for each hit you made [[recently]]`,
    state: { hits: [] },
    transient: true,
    ownBuffs: ['rapidSlashes'],
    react: {
        hit(ctx) {
            const last = ctx.state.hits.at(-1);
            ctx.state.hits =
                last?.[0] === ctx.now
                    ? [...ctx.state.hits.slice(0, -1), [ctx.now, last[1] + 1]]
                    : [...ctx.state.hits, [ctx.now, 1]];
            follow(ctx);
        },
        update: follow,
    },
});
