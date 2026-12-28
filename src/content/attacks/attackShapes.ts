import type {
    Actor,
    Fan,
    PelletsDef,
    SkillContext,
    SkillDef,
    Vec2,
    WeaponDef,
} from '../../sim/api.ts';
import { toRadians } from '../defineSkill.ts';
import { toVector } from '../direction.ts';
import { flyFan, flyOn, flyToFirst } from '../straightFlight.ts';

/** Seconds that a shot flies to the end of its range, as the `shot`, `thorn` and `thrownCard` effects draw it. */
export const SHOT_FLIGHT = 0.35;
const SHOT_WIDTH = 0.3;
const PELLET_WIDTH = 0.15;
/** Between two looks at what something touches that flies through everyone, in seconds. */
const STEP = 1 / 60;
/** How far from the middle each of two weapons lands that come down side by side. */
const BESIDE = 0.7;

/** Everyone whom a part of an attack has hit at the same moment, and where. */
export interface Struck {
    targets: readonly Actor[];
    at: Vec2;
}

/** What an attack tells of while it goes on. */
export interface Listener {
    /** Everyone it landed on, at once or one after another, and the same one again if several shots hit them. */
    onStruck: (struck: Struck) => void;
    /** Once, where it comes down first, whether or not that hits anyone. */
    onLand?: ((at: Vec2) => void) | undefined;
}

/** Where an attack goes and whom it hits, whatever skill uses it. */
export interface AttackShape extends Pick<SkillDef, 'area' | 'carries'> {
    /** What it fires with a weapon, if that is more than one shot. */
    fan?: (weapon: Pick<WeaponDef, 'pellets'> | undefined) => Fan;
    /** The share of the damage that each pellet deals, if the weapon says how many it fires. */
    getPelletShare?: (weapon: Pick<WeaponDef, 'pellets'>) => number;
    /**
     * Deals the damage. `margin` is how far a single shot may go past someone and still meet them. Everything else is
     * wide enough by itself.
     */
    strike(ctx: SkillContext, damage: number, listener: Listener, margin?: number): Promise<void>;
}

/** One that can also go in every direction at once, as light ones do. */
export interface TurningShape extends AttackShape {
    /** Hits everyone around, and nobody more often than the attack itself would. */
    allAround: AttackShape;
}

const FULL_CIRCLE = 360;
/** How much wider a thrust gets for each part that it gets longer. */
const THRUST_WIDENS = 2 / 3;
/** Of single shots that go in every direction. So close together that nobody within 3.5 m is between two. */
const SHOTS_AROUND = 15;
/** How many times as many pellets as straight ahead, for about as many to hit someone a few steps away. */
const CONES_AROUND = 6;

/** So many shots all around, evenly spread, one of them straight ahead if they are an odd number. */
const spreadAround = (shots: number): Fan => ({
    shots,
    arc: toRadians(FULL_CIRCLE * (1 - 1 / shots)),
});

/** Where something straight ahead ends that meets nobody on its way. */
const getEndAhead = (ctx: SkillContext): Vec2 => {
    const { position, facing } = ctx.user;
    const way = toVector(facing, ctx.range);
    return ctx.getEnd({ x: position.x + way.x, y: position.y + way.y });
};

/** Tells of the first place that something comes down, and of no other. */
function tellOnce(onLand: Listener['onLand']) {
    let hasLanded = false;
    return (at: Vec2) => {
        if (!hasLanded) onLand?.({ ...at });
        hasLanded = true;
    };
}

const getMiddle = (targets: readonly Actor[]): Vec2 => ({
    x: targets.reduce((sum, { position }) => sum + position.x, 0) / targets.length,
    y: targets.reduce((sum, { position }) => sum + position.y, 0) / targets.length,
});

/** Seconds in which a sweep pushes someone back. */
const PUSH_SECONDS = 0.22;

/** Away from the user, and ahead of them for whoever stands right on them. */
function pushBack(ctx: SkillContext, target: Actor, metres: number): void {
    const { user } = ctx;
    const [x, y] = [target.position.x - user.position.x, target.position.y - user.position.y];
    const angle = Math.hypot(x, y) > 0.01 ? Math.atan2(y, x) : user.facing;
    ctx.push(target, toVector(angle, metres), PUSH_SECONDS);
}

/** Everyone whom an area touches at once. With `pushes`, they are pushed back by so many metres, whatever else pushes them. */
const hitAll = (area: AttackShape['area'], pushes = 0): AttackShape => ({
    area,
    async strike(ctx, damage, { onStruck, onLand }) {
        onLand?.(getEndAhead(ctx));
        const hits = await Promise.all(
            ctx.targets({ by: 'body', damage }).map(async (target) => {
                const { landed } = await ctx.damage(target, damage);
                return landed ? [target] : [];
            }),
        );
        const targets = hits.flat();
        if (targets.length > 0) onStruck({ targets, at: getMiddle(targets) });
        if (pushes > 0) for (const target of targets) pushBack(ctx, target, pushes);
    },
});

/** All around, as far as that. */
const turn = (range: number): AttackShape =>
    hitAll({ range, arc: toRadians(FULL_CIRCLE), widens: 1 });

/** Everyone in front, this far and this many degrees wide, or around whoever turns with it. */
export const swing = (range: number, degrees: number): TurningShape => ({
    ...hitAll({ range, arc: toRadians(degrees), widens: 1 }),
    allAround: turn(range),
});

/** Everyone straight ahead, in a lane this long and wide in metres. With more ground, it gets longer rather than wider. */
export const thrust = (range: number, width: number): TurningShape => ({
    ...hitAll({ range, width, widens: THRUST_WIDENS }),
    allAround: turn(range),
});

/** The same as a swing, but never all around. It may push everyone back by so many metres. */
export const sweep = (range: number, degrees: number, pushes = 0): AttackShape =>
    hitAll({ range, arc: toRadians(degrees), widens: 1 }, pushes);

/** How far a dash goes, however much area it has, in how many seconds, and how far away one has to aim for it. */
export const DASH = { metres: 4, seconds: 0.2, leastAim: 2.5 } as const;
/** How much wider the lane of a dash gets for each part that it gets longer, as its length should stay easy to tell. */
const DASH_WIDENS = 3;

/**
 * Through everyone in a lane, with its user right behind the weapon. If they aim at someone close, they stay where they are
 * and hit the same lane. All of it is hit as they set off.
 */
export const dash = (range: number, width: number): AttackShape => ({
    ...hitAll({ range, width, widens: DASH_WIDENS }),
    carries: {
        by: 'dash',
        // Off at once, and still by the end.
        speed: (seconds) => ((2 * DASH.metres) / DASH.seconds) * (1 - seconds / DASH.seconds),
        steering: 'none',
        step: { seconds: DASH.seconds, leastAim: DASH.leastAim },
    },
});

async function burst(
    ctx: SkillContext,
    at: Vec2,
    { radius, damage }: { radius: number; damage: number },
    { onStruck, onLand }: Listener,
) {
    onLand?.({ ...at });
    const hits = await ctx.explode(at, radius, damage);
    const targets = hits.flatMap(({ target, landed }) => (landed ? [target] : []));
    if (targets.length > 0) onStruck({ targets, at: getMiddle(targets) });
}

/** Everyone around a spot on the ground, this far ahead. */
export const slam = (ahead: number, radius: number): AttackShape => ({
    area: { range: ahead, arc: toRadians(60) },
    strike(ctx, damage, listener) {
        const { position, facing } = ctx.user;
        const way = toVector(facing, ctx.range);
        const aside = toVector(facing + Math.PI / 2, BESIDE * ctx.side);
        const spot = { x: position.x + way.x + aside.x, y: position.y + way.y + aside.y };
        return burst(ctx, spot, { radius, damage }, listener);
    },
});

/** At the first one in its way. */
export const shot = (range: number): TurningShape => ({
    area: { range, arc: toRadians(6) },
    async strike(ctx, damage, { onStruck, onLand }, margin = 0) {
        const flight = { width: SHOT_WIDTH + margin, seconds: SHOT_FLIGHT };
        const { at, target } = await flyToFirst(ctx, { ...flight, damage });
        onLand?.(target ? { ...target.position } : at);
        if (!target) return;
        const { landed } = await ctx.damage(target, damage, { direct: true });
        if (landed) onStruck({ targets: [target], at: { ...target.position } });
    },
    allAround: {
        area: { range, arc: toRadians(FULL_CIRCLE) },
        fan: () => spreadAround(SHOTS_AROUND),
        // Someone close is met by several, but it is one attack, and so hits them once.
        strike: (ctx, damage, listener) => strikeAsFan(ctx, damage, listener, true),
    },
});

/** The same, but it bursts there or at the end of its way, and only that hits. */
export const burstingShot = (range: number, radius: number): AttackShape => ({
    area: { range, arc: toRadians(6) },
    async strike(ctx, damage, listener, margin = 0) {
        const flight = { width: SHOT_WIDTH + margin, seconds: SHOT_FLIGHT };
        const { at, target } = await flyToFirst(ctx, { ...flight, damage: 0 });
        if (!target || margin === 0) return burst(ctx, at, { radius, damage }, listener);
        // It noticed them from further away than it is wide, so it still has to get there.
        const { x, y } = target.position;
        await ctx.wait((Math.hypot(x - at.x, y - at.y) / ctx.range) * SHOT_FLIGHT);
        return burst(ctx, { ...target.position }, { radius, damage }, listener);
    },
});

/** Fires all of a skill's shots, each at the first one in its way. With `isOne`, only the first that meets someone hits them. */
async function strikeAsFan(
    ctx: SkillContext,
    each: number,
    { onStruck, onLand }: Listener,
    isOne = false,
) {
    const land = tellOnce(onLand);
    const met = new Set<number>();
    const hits: Promise<void>[] = [];
    const hit = async (target: Actor) => {
        const { landed } = await ctx.damage(target, each, { direct: true });
        if (landed) onStruck({ targets: [target], at: { ...target.position } });
    };
    await flyFan(ctx, {
        ...{ damageAt: () => each, width: SHOT_WIDTH, seconds: SHOT_FLIGHT },
        onMeet(target) {
            land(target.position);
            if (isOne && met.has(target.id)) return;
            met.add(target.id);
            hits.push(hit(target));
        },
    });
    land(getEndAhead(ctx));
    await Promise.all(hits);
}

/** Several side by side, each at the first one in its way. They share the damage. */
export const shots = (range: number, count: number, degrees: number): AttackShape => ({
    area: { range, arc: toRadians(degrees) },
    fan: () => ({ shots: count, arc: toRadians(degrees) }),
    strike: (ctx, damage, listener) => strikeAsFan(ctx, damage / count, listener),
});

/** What a weapon that says nothing about pellets fires. */
const SINGLE: PelletsDef = { count: 1, less: 0 };

const getPelletShare = (
    { pellets = SINGLE }: Pick<WeaponDef, 'pellets'>,
    barrels: number,
): number => (1 - pellets.less) / barrels;

/** How far apart pellets are at most as they set off, in metres, so that few of them don't miss whoever stands right ahead. */
const WIDEST_GAP = 0.12;

/**
 * All the pellets that `fan` says, each at the first one in its way and with its own share of the damage. `barrels` share
 * it too. Those that get to someone at the same moment hit as one, so that it is one number and one blow.
 */
const scatterAs = (
    range: number,
    degrees: number,
    fan: (count: number) => Fan,
    barrels: number,
): AttackShape => ({
    area: { range, arc: toRadians(degrees) },
    fan: ({ pellets = SINGLE } = {}) => fan(pellets.count),
    getPelletShare: (weapon) => getPelletShare(weapon, barrels),
    async strike(ctx, damage, { onStruck, onLand }) {
        const each = damage * getPelletShare(ctx.weapon ?? {}, barrels);
        const land = tellOnce(onLand);
        const hits: Promise<void>[] = [];
        const hit = async (target: Actor, shots: number) => {
            const { landed } = await ctx.damage(target, each * shots, { direct: true, shots });
            if (landed) onStruck({ targets: [target], at: { ...target.position } });
        };
        await flyFan(ctx, {
            ...{ damageAt: () => each, width: PELLET_WIDTH, seconds: SHOT_FLIGHT, asOne: true },
            onMeet(target, _, shots) {
                land(target.position);
                hits.push(hit(target, shots));
            },
        });
        land(getEndAhead(ctx));
        await Promise.all(hits);
    },
});

/** How wide a bunch of pellets is as it sets off, in metres, and by how many degrees it spreads. */
interface Bunch {
    wide: number;
    degrees: number;
}

/**
 * The pellets that the weapon says it fires, as many from each barrel: a messy bunch, at most so many metres wide at first, that
 * flies almost straight and spreads by so many degrees.
 */
export const scatterAll = (range: number, { wide, degrees }: Bunch, barrels: number): AttackShape =>
    scatterAs(
        range,
        degrees,
        (count) => {
            const shots = count * barrels;
            const spread = Math.min(wide, (shots - 1) * WIDEST_GAP);
            return { shots, arc: toRadians(shots > 1 ? degrees : 0), bunch: { wide: spread } };
        },
        barrels,
    );

/** The pellets of one barrel. */
export const scatter = (range: number, bunch: Bunch): TurningShape => ({
    ...scatterAll(range, bunch, 1),
    allAround: scatterAs(range, FULL_CIRCLE, (count) => spreadAround(count * CONES_AROUND), 1),
});

/** Through everyone in a line. */
export const pierce = (range: number): AttackShape => ({
    area: { range, arc: toRadians(6) },
    async strike(ctx, damage, { onStruck, onLand }, margin = 0) {
        const land = tellOnce(onLand);
        const width = SHOT_WIDTH + margin;
        const { facing } = ctx.user;
        const start = { ...ctx.user.position };
        const hits = { by: 'projectile', damage, pierces: true } as const;
        const met = new Set<number>();
        const landings: Promise<void>[] = [];
        const hit = async (target: Actor) => {
            const { landed } = await ctx.damage(target, damage, { direct: true });
            if (landed) onStruck({ targets: [target], at: { ...target.position } });
        };
        /** Where it last looked. Nowhere at first, so that it meets nobody behind its user. */
        let from: Vec2 | undefined;
        const step = (ctx.range / SHOT_FLIGHT) * STEP;
        for (let flown = width; flown <= ctx.range; flown = flyOn(flown, step, ctx.range)) {
            const way = toVector(facing, flown);
            const at = { x: start.x + way.x, y: start.y + way.y };
            for (const target of ctx.opponents(at, width, { from: from ?? at, hits })) {
                if (met.has(target.id)) continue;
                met.add(target.id);
                land(target.position);
                landings.push(hit(target));
            }
            from = at;
            if (ctx.getEnd(at) !== at) break;
            await ctx.wait(STEP);
        }
        land(getEndAhead(ctx));
        await Promise.all(landings);
    },
});
