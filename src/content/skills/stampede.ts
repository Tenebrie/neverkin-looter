import type { Actor } from '../../sim/api.ts';
import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { toVector } from '../direction.ts';
import { costsSap, paySap } from '../treeSap.ts';
import { forBriar } from '../forestLook.ts';

const SPEED = 16;
/**
 * How squarely she has to run into something for a crash, see `getImpact`. This is about 23 degrees:
 * anything flatter, and she runs along the wall.
 */
const CRASH = 0.15;
/** Between two looks at who is in the way. */
const STEP = 0.05;
const COST = 25;
const UPKEEP = { sap: 5, every: 0.1 };

/** Runs for as long as there is sap, and sweeps up everyone in her way. Walls end it, with a bang. */
export const stampede = definePlayerSkill({
    name: 'Stampede',
    description: ({ damage, crash }) =>
        `Charge towards the cursor for ${damage} damage, and push enemies along in front of you. When you stop, they are thrown forwards and Airborne.\nRunning into a wall ends the charge. Enemies you push are crushed for ${crash} damage and Stunned.\nCosts ${COST} sap. Hold to keep going, for ${UPKEEP.sap / UPKEEP.every} more every second.`,
    icon: 'M2 6 L9 12 L2 18 L2 14 L4.5 12 L2 10 Z M9 6 L16 12 L9 18 L9 14 L11.5 12 L9 10 Z M16 6 L23 12 L16 18 L16 14 L18.5 12 L16 10 Z',
    ...forBriar('movement'),
    vfx: {
        trail: 'hooves',
        strike: { material: 'hoof', lands: 'slam' },
        impact: 'blow',
        variants: { crash: { explosion: 'slam' }, halt: { explosion: 'slam' } },
    },

    scales: { damage: 'attack', crash: 'attack' },
    windup: 0.08,
    // The shortest she can run.
    recovery: 0.35,
    cooldown: 1,
    moveFactor: 1,
    area: { range: 1.7, arc: toRadians(360) },
    values: { damage: 2.4, crash: 3.55, width: 1.7, gap: 1.7, shove: 8, toss: 2.5 },
    ...costsSap(COST, { hue: -8, light: -0.04 }),
    channel: { every: UPKEEP.every, pay: paySap(UPKEEP.sap) },
    // Wide turns only. Once she runs, she mostly runs straight.
    carries: { by: 'dash', speed: () => SPEED, steering: { by: 'aim', speed: 1.6 } },
    async execute(ctx) {
        const { damage, crash, width, gap, shove, toss } = ctx.values;
        const { user } = ctx;
        const met = new Set<number>();
        const alliesMet = new Set<number>();
        /** Everyone she pushes along, and how far from the middle of her path. */
        const carried: { target: Actor; aside: number }[] = [];
        /** Where she was when she last looked. */
        let from = { ...user.position };
        const look = () => {
            const { position, facing } = user;
            // Usually as far as she runs in that time, and further for someone who attacks faster.
            const step = Math.max(
                SPEED * STEP,
                Math.hypot(position.x - from.x, position.y - from.y),
            );
            const [ahead, side] = [toVector(facing, 1), toVector(facing + Math.PI / 2, 1)];
            const inTheWay = ctx.opponents(position, width, {
                from,
                hits: { by: 'body', damage, met: alliesMet },
            });
            from = { ...position };
            for (const target of inTheWay) {
                if (met.has(target.id)) continue;
                met.add(target.id);
                void ctx.damage(target, damage, { direct: true });
                ctx.release(target);
                // Someone heavy is only shoved aside. The others are carried from the next line on.
                if (!ctx.push(target, toVector(facing, shove), 0.3)) continue;
                const [x, y] = [target.position.x - position.x, target.position.y - position.y];
                carried.push({ target, aside: (x * side.x + y * side.y) * 0.5 });
            }
            for (const { target, aside } of carried) {
                const front = gap + step;
                const x = position.x + ahead.x * front + side.x * aside - target.position.x;
                const y = position.y + ahead.y * front + side.y * aside - target.position.y;
                // Faster than she is, but nobody should seem to teleport.
                const part = Math.min(1, (step * 2) / Math.max(0.01, Math.hypot(x, y)));
                ctx.push(target, { x: x * part, y: y * part }, STEP);
            }
        };
        let hasCrashed = false;
        look();
        do {
            await ctx.wait(STEP);
            look();
            // Also if she stopped in the same moment, such as when the button was let go.
            hasCrashed = ctx.getImpact() >= CRASH;
        } while (ctx.isInUse() && !hasCrashed);
        if (hasCrashed) {
            ctx.endUse();
            const front = toVector(user.facing, gap);
            const { x, y } = user.position;
            ctx.show({ x: x + front.x, y: y + front.y }, 2.2, { variant: 'crash' });
            // Whoever is between her and the wall is crushed too, even if she hadn't reached them yet.
            const between = ctx.opponents({ x: x + front.x, y: y + front.y }, width, {
                hits: { by: 'body', damage: crash },
            });
            for (const target of new Set([...carried.map((one) => one.target), ...between])) {
                void ctx.damage(target, crash, { direct: true });
                ctx.push(target, { x: 0, y: 0 }, 0);
                ctx.give(target, 'stunned');
            }
            return;
        }
        // Every charge ends with her hooves in the ground, which is what throws them.
        const ahead = toVector(user.facing, 0.9);
        const { x, y } = user.position;
        ctx.show({ x: x + ahead.x, y: y + ahead.y }, 1.3, { variant: 'halt' });
        for (const { target } of carried) {
            ctx.push(target, toVector(user.facing, toss), 0.2);
            ctx.give(target, 'airborne');
        }
    },
});
