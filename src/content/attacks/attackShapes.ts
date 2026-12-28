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
import { flyFan, flyToFirst } from '../straightFlight.ts';

/** Seconds that a shot flies to the end of its range, as the `shot`, `thorn` and `thrownCard` effects draw it. */
export const SHOT_FLIGHT = 0.35;
/** The same for what goes through everyone, as the `needle` effect draws it. */
const PIERCING_FLIGHT = 0.16;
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

/** Where an attack goes and whom it hits, whatever skill uses it. */
export interface AttackShape extends Pick<SkillDef, 'area'> {
    /** What it fires with a weapon, if that is more than one shot. */
    fan?: (weapon: Pick<WeaponDef, 'pellets'> | undefined) => Fan;
    /**
     * Deals the damage. `onStruck` hears of everyone it landed on, at once or one after another, and of the same
     * one again if several shots hit them. `margin` is how far a single shot may go past someone and still meet them.
     * Everything else is wide enough by itself.
     */
    strike(
        ctx: SkillContext,
        damage: number,
        onStruck: (struck: Struck) => void,
        margin?: number,
    ): Promise<void>;
}

const getMiddle = (targets: readonly Actor[]): Vec2 => ({
    x: targets.reduce((sum, { position }) => sum + position.x, 0) / targets.length,
    y: targets.reduce((sum, { position }) => sum + position.y, 0) / targets.length,
});

/** Everyone in front, this far and this many degrees wide. */
export const swing = (range: number, degrees: number): AttackShape => ({
    area: { range, arc: toRadians(degrees) },
    async strike(ctx, damage, onStruck) {
        const hits = await Promise.all(
            ctx.targets({ by: 'body', damage }).map(async (target) => {
                const { landed } = await ctx.damage(target, damage);
                return landed ? [target] : [];
            }),
        );
        const targets = hits.flat();
        if (targets.length > 0) onStruck({ targets, at: getMiddle(targets) });
    },
});

async function burst(
    ctx: SkillContext,
    at: Vec2,
    { radius, damage }: { radius: number; damage: number },
    onStruck: (struck: Struck) => void,
) {
    const hits = await ctx.explode(at, radius, damage);
    const targets = hits.flatMap(({ target, landed }) => (landed ? [target] : []));
    if (targets.length > 0) onStruck({ targets, at: getMiddle(targets) });
}

/** Everyone around a spot on the ground, this far ahead. */
export const slam = (ahead: number, radius: number): AttackShape => ({
    area: { range: ahead, arc: toRadians(60) },
    strike(ctx, damage, onStruck) {
        const { position, facing } = ctx.user;
        const way = toVector(facing, ctx.range);
        const aside = toVector(facing + Math.PI / 2, BESIDE * ctx.side);
        const spot = { x: position.x + way.x + aside.x, y: position.y + way.y + aside.y };
        return burst(ctx, spot, { radius, damage }, onStruck);
    },
});

/** The first one in its way. With a radius, it bursts there or at the end of its way, and only that hits. */
export const shot = (range: number, radius?: number): AttackShape => ({
    area: { range, arc: toRadians(6) },
    async strike(ctx, damage, onStruck, margin = 0) {
        const flight = { width: SHOT_WIDTH + margin, seconds: SHOT_FLIGHT };
        if (radius !== undefined) {
            const { at, target } = await flyToFirst(ctx, { ...flight, damage: 0 });
            if (!target || margin === 0) return burst(ctx, at, { radius, damage }, onStruck);
            // It noticed them from further away than it is wide, so it still has to get there.
            const { x, y } = target.position;
            await ctx.wait((Math.hypot(x - at.x, y - at.y) / ctx.range) * SHOT_FLIGHT);
            return burst(ctx, { ...target.position }, { radius, damage }, onStruck);
        }
        const { target } = await flyToFirst(ctx, { ...flight, damage });
        if (!target) return;
        const { landed } = await ctx.damage(target, damage, { direct: true });
        if (landed) onStruck({ targets: [target], at: { ...target.position } });
    },
});

/** Several side by side, each at the first one in its way. They share the damage. */
export const shots = (range: number, count: number, degrees: number): AttackShape => ({
    area: { range, arc: toRadians(degrees) },
    fan: () => ({ shots: count, arc: toRadians(degrees) }),
    async strike(ctx, damage, onStruck) {
        const each = damage / count;
        const hits: Promise<void>[] = [];
        const hit = async (target: Actor) => {
            const { landed } = await ctx.damage(target, each, { direct: true });
            if (landed) onStruck({ targets: [target], at: { ...target.position } });
        };
        await flyFan(ctx, {
            ...{ damageAt: () => each, width: SHOT_WIDTH, seconds: SHOT_FLIGHT },
            onMeet: (target) => hits.push(hit(target)),
        });
        await Promise.all(hits);
    },
});

/** What a weapon that says nothing about pellets fires. */
const SINGLE: PelletsDef = { count: 1, less: 0 };

/** How far apart pellets fly at most, in degrees, so that few of them don't miss whoever stands right ahead. */
const WIDEST_GAP = 8;

/**
 * A cone of the pellets that the weapon says it fires, each at the first one in its way. `barrels` fire as many each, and
 * share the damage. Those that get to someone at the same moment hit as one, so that it is one number and one blow.
 */
export const scatter = (range: number, degrees: number, barrels = 1): AttackShape => ({
    area: { range, arc: toRadians(degrees) },
    fan({ pellets = SINGLE } = {}) {
        const count = pellets.count * barrels;
        return { shots: count, arc: toRadians(Math.min(degrees, (count - 1) * WIDEST_GAP)) };
    },
    async strike(ctx, damage, onStruck) {
        const { pellets = SINGLE } = ctx.weapon ?? {};
        const each = (damage * (1 - pellets.less)) / barrels;
        const hits: Promise<void>[] = [];
        const hit = async (target: Actor, shots: number) => {
            const { landed } = await ctx.damage(target, each * shots, { direct: true, shots });
            if (landed) onStruck({ targets: [target], at: { ...target.position } });
        };
        await flyFan(ctx, {
            ...{ damageAt: () => each, width: PELLET_WIDTH, seconds: SHOT_FLIGHT, asOne: true },
            onMeet: (target, _, shots) => hits.push(hit(target, shots)),
        });
        await Promise.all(hits);
    },
});

/** Through everyone in a line. */
export const pierce = (range: number): AttackShape => ({
    area: { range, arc: toRadians(6) },
    async strike(ctx, damage, onStruck, margin = 0) {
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
        const step = (ctx.range / PIERCING_FLIGHT) * STEP;
        for (let flown = width; flown <= ctx.range; flown += step) {
            const way = toVector(facing, flown);
            const at = { x: start.x + way.x, y: start.y + way.y };
            for (const target of ctx.opponents(at, width, { from: from ?? at, hits })) {
                if (met.has(target.id)) continue;
                met.add(target.id);
                landings.push(hit(target));
            }
            from = at;
            if (ctx.getEnd(at) !== at) break;
            await ctx.wait(STEP);
        }
        await Promise.all(landings);
    },
});
