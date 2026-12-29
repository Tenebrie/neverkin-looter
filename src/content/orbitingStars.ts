import type { Actor, BuffDef, MomentContext, OrbitSpot, Vec2 } from '../sim/api.ts';

// Stars that circle someone and burst at whoever they touch. Where each one is follows from the time and from whom it circles, and
// nothing else, so everyone sees it where the server has it, and nothing has to be sent.

type BurstStar = `burstStar${1 | 2 | 3 | 4 | 5}`;

interface OrbitingStar {
    /** The buff that whoever it circles has from when it bursts until it is back. */
    burst: BurstStar;
    /** From whoever it circles, in metres, and how far it strays from there. */
    distance: number;
    strays: number;
    /** Where it begins, and how far it gets in a second, in radians. */
    from: number;
    pace: number;
    height: number;
    /** Seconds until it is back. No two are the same, so that they come back one after another. */
    regrows: number;
}

/** Two near ones and three farther out, which are slower, as with planets. Each goes its own way. */
const STARS: readonly OrbitingStar[] = [
    {
        burst: 'burstStar1',
        ...{ distance: 1.35, strays: 0.18, from: 0.4, pace: 1.5 },
        ...{ height: 1.15, regrows: 3 },
    },
    {
        burst: 'burstStar2',
        ...{ distance: 1.55, strays: 0.14, from: 3.3, pace: 1.32 },
        ...{ height: 0.8, regrows: 3.6 },
    },
    {
        burst: 'burstStar3',
        ...{ distance: 2.3, strays: 0.26, from: 1.5, pace: 0.98 },
        ...{ height: 1, regrows: 4.2 },
    },
    {
        burst: 'burstStar4',
        ...{ distance: 2.5, strays: 0.2, from: 3.7, pace: 0.86 },
        ...{ height: 1.3, regrows: 4.8 },
    },
    {
        burst: 'burstStar5',
        ...{ distance: 2.4, strays: 0.3, from: 5.6, pace: 0.92 },
        ...{ height: 0.7, regrows: 5.4 },
    },
];
export const STAR_COUNT = STARS.length;

/** How close to a star someone's body has to come for it to burst, and how far that reaches, in metres. */
const TOUCHES = 0.25;
export const STAR_BURST = 1.2;
/** Further than this from whoever they circle, nobody can touch any. */
const FARTHEST = Math.max(...STARS.map(({ distance, strays }) => distance + strays)) + TOUCHES;

/** One for each star, on whoever it circles, for as long as it isn't there. */
export const burstStars = Object.fromEntries(
    STARS.map(({ burst, regrows }) => [burst, { seconds: regrows }]),
) as Record<BurstStar, BuffDef>;

type Wearer = Readonly<Pick<Actor, 'id' | 'position' | 'buffs'>>;

function placeStar(star: OrbitingStar, { id, position }: Wearer, seconds: number): Vec2 {
    const { distance, strays, from, pace } = star;
    // It is ahead of its time and behind it by turns, nearer and farther, and never in step with another.
    const angle = from + id * 2.4 + pace * seconds + 0.4 * Math.sin(pace * 0.61 * seconds + from);
    const out = distance + strays * Math.sin(pace * 0.83 * seconds + from * 2);
    return { x: position.x + Math.cos(angle) * out, y: position.y + Math.sin(angle) * out };
}

/** The stars that circle someone now, but for those that have burst. */
export const listOrbitingStars = (wearer: Wearer, seconds: number): OrbitSpot[] =>
    STARS.flatMap((star, index) =>
        star.burst in wearer.buffs
            ? []
            : [{ index, position: placeStar(star, wearer, seconds), height: star.height }],
    );

/** Has every star burst that touches an enemy, for this much astral damage to all around it. */
export function burstTouching(ctx: MomentContext, damage: number): void {
    // Nobody behind a wall, even if a star is there.
    const near = ctx.opponentsNear(ctx.self.position, FARTHEST);
    if (near.length === 0) return;
    for (const { index, position } of listOrbitingStars(ctx.self, ctx.now)) {
        const isTouched = ctx
            .opponentsNear(position, TOUCHES)
            .some((enemy) => enemy.health > 0 && near.includes(enemy));
        if (!isTouched) continue;
        ctx.give(ctx.self, STARS[index]!.burst);
        ctx.explode(position, STAR_BURST, damage, { astral: 1 }, 'starburst');
    }
}
