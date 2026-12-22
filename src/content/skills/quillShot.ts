import { toRadians, defineMonsterSkill } from '../defineSkill.ts';
import { BLOOM_THEME } from '../bloomTheme.ts';
import { flySpine } from '../quillFlight.ts';

/** `apart` is between two spines, in seconds, as `createQuillShot` draws them. */
const values = { damage: 6, spines: 2, apart: 0.22, width: 0.2, range: 9 };

/** Turns its back and shakes two spines loose, one behind the other. One step aside avoids both. */
export const quillShot = defineMonsterSkill({
    theme: BLOOM_THEME,
    vfx: { cast: 'quillShot', pose: 'bristle' },

    windup: 0.8,
    recovery: 0.6,
    cooldown: 2.6,
    moveFactor: 0,
    area: { range: values.range, arc: toRadians(6) },
    values,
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
