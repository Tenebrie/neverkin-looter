import { toRadians, defineBasicAttack } from '../defineSkill.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';
import { flySpine } from '../quillFlight.ts';

/** `apart` is between two spines, in seconds, as `createQuillShot` draws them. */
const values = { damage: 5, spines: 2, apart: 0.12, width: 0.2, range: 9 };

/** Whips its back around and shakes two fast spines loose, one behind the other. */
export const quillShot = defineBasicAttack({
    theme: BLOOM_THEME,
    vfx: { cast: 'quillShot', pose: 'bristle' },

    windup: 0.2,
    recovery: 0.6,
    cooldown: 2,
    moveFactor: 0,
    area: { range: values.range, arc: toRadians(6) },
    values,
    dealsInAll: ({ damage, spines }) => damage * spines,
    outlivesUser: true,
    async execute(ctx) {
        const { spines, apart } = ctx.values;
        const { facing } = ctx.user;
        const start = { ...ctx.user.position };
        await Promise.all(
            Array.from({ length: spines }, async (_, index) => {
                if (index > 0) await ctx.wait(index * apart);
                await flySpine(ctx, start, facing);
            }),
        );
    },
});
