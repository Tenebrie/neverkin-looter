import { shadeTheme } from '../shadeTheme.ts';
import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { FOOL_KINDS, FOOL_SECONDS } from '../actors/fools.ts';
import { ARCANA_THEME } from '../tarotCards.ts';

const SECONDS = 0.15;

/** One step off the edge of a cliff. Whoever goes on hitting what is left there is the fool. */
export const theFool = definePlayerSkill({
    name: 'The Fool',
    description: () =>
        `Vanish, and appear where you are moving, or towards the cursor when standing still.\nA flickering picture of you stays behind for up to ${FOOL_SECONDS} s, for enemies to attack.\n[[Interrupting]].`,
    icon: 'M11 2 A2.6 2.6 0 1 0 11.01 2 Z M8 8 L13.5 8 L17 11.5 L21 10.5 L21.5 12.5 L16 14 L13.5 12 L13 15.5 L16 19 L14 23 L12 22 L13 19.5 L10 16.5 L6 21 L4 19.5 L8 14 Z M1.5 5 L6 3.5 L7 7.5 L2.5 9 Z',
    theme: shadeTheme(ARCANA_THEME, { hue: 12, light: 0.02 }),
    vfx: { pose: 'roll', trail: 'afterimage', ghosts: true },
    category: 'movement',

    windup: 0,
    recovery: SECONDS,
    cooldown: 3.5,
    moveFactor: 1,
    area: { range: 0.8, arc: toRadians(360) },
    aimBy: 'movement',
    evades: SECONDS,
    interrupts: true,
    values: { distance: 6 },
    carries: {
        by: 'dash',
        speed: (_, { distance }) => distance / SECONDS,
        steering: { by: 'moving', speed: 0 },
    },
    execute(ctx) {
        const { gender = 'female', position } = ctx.user;
        ctx.summon(
            FOOL_KINDS[gender],
            { ...position },
            {
                buffs: { fading: 1 },
                dressedAs: ctx.user,
            },
        );
    },
});
