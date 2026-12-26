import { definePlayerSkill, toRadians, CAST_PACE } from '../defineSkill.ts';
import { toVector } from '../direction.ts';
import { gainSap } from '../treeSap.ts';
import { FINISH, SPEAR_ICON } from './aerialSlam.ts';
import { forBriar } from '../forestLook.ts';

/** Every third strike of Aerial Slam, down on the ground ahead of her. */
export const aerialSlamFinish = definePlayerSkill({
    name: 'Aerial Slam',
    description: ({ damage, sap }) =>
        `Slam the ground for ${damage} damage. Enemies hit are Airborne. Hitting anyone gives ${sap} sap.`,
    icon: SPEAR_ICON,
    ...forBriar('basic'),
    vfx: { pose: 'overhead', explosion: 'slam' },

    needs: 'melee',
    scales: { damage: 'weapon' },
    adds: { damage: { spell: 0.25 }, sap: { spell: 0.018 } },
    windup: 0.44,
    recovery: 0.4,
    moveFactor: CAST_PACE,
    // Up to the middle of where it lands.
    area: { range: 2.5, arc: toRadians(60) },
    values: { damage: FINISH.damage, sap: FINISH.sap, radius: 2.8, push: 0.4, seconds: 0.15 },
    changeSelf: (self) => self.take('rhythm'),
    async execute(ctx) {
        const { damage, sap, radius, push, seconds } = ctx.values;
        const { position, facing } = ctx.user;
        const ahead = toVector(facing, ctx.range);
        const spot = { x: position.x + ahead.x, y: position.y + ahead.y };
        const by = toVector(facing, push);
        const hits = (await ctx.explode(spot, radius, damage)).map(({ target, landed }) => {
            if (!landed) return false;
            ctx.push(target, by, seconds);
            ctx.give(target, 'airborne');
            return true;
        });
        gainSap(ctx, sap, hits);
    },
});
