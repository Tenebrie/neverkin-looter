import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { toVector } from '../direction.ts';
import { costsSap, SAP_PALETTE } from '../treeSap.ts';

const SECONDS = 0.5;
/** Between two looks at who is in the way. */
const STEP = 0.05;
const COST = 40;

/** Runs through everyone, and leaves them in a heap where she stops. */
export const stampede = definePlayerSkill({
    name: 'Stampede',
    description: ({ damage }) =>
        `Costs ${COST} sap. Charge ahead, deal ${damage} damage to everyone in your way, and push them along in front of you.`,
    icon: 'M2 6 L9 12 L2 18 L2 14 L4.5 12 L2 10 Z M9 6 L16 12 L9 18 L9 14 L11.5 12 L9 10 Z M16 6 L23 12 L16 18 L16 14 L18.5 12 L16 10 Z',
    look: { palette: SAP_PALETTE, trail: 'hooves' },

    windup: 0.08,
    recovery: SECONDS,
    cooldown: 1,
    moveFactor: 1,
    area: { range: 1.7, arc: toRadians(360) },
    values: { damage: 16, distance: 9, width: 1.7, beyond: 1.6 },
    ...costsSap(COST),
    dash: (seconds, { distance }) => (distance / SECONDS) * (1.2 - (0.4 * seconds) / SECONDS),
    async execute(ctx) {
        const { damage, distance, width, beyond } = ctx.values;
        const { position, facing } = ctx.user;
        const start = { ...position };
        const [ahead, aside] = [toVector(facing, 1), toVector(facing + Math.PI / 2, 1)];
        const met = new Set<number>();
        for (let passed = 0; passed < SECONDS; passed += STEP) {
            for (const target of ctx.opponents(ctx.user.position, width)) {
                if (met.has(target.id)) continue;
                met.add(target.id);
                void ctx.damage(target, damage, { direct: true });
                const [x, y] = [target.position.x - start.x, target.position.y - start.y];
                // To where she will stop, and closer to the middle of her path.
                const onwards = Math.max(1, distance + beyond - (x * ahead.x + y * ahead.y));
                const inwards = (x * aside.x + y * aside.y) * -0.6;
                const by = {
                    x: ahead.x * onwards + aside.x * inwards,
                    y: ahead.y * onwards + aside.y * inwards,
                };
                // Faster than she runs, so that they stay in front of her.
                ctx.push(target, by, Math.max(0.1, (SECONDS - passed) * 0.65));
            }
            await ctx.wait(STEP);
        }
    },
});
