import { toRadians, defineBodyDodge } from '../defineSkill.ts';

const SECONDS = 0.35;
const DODGE_SECONDS = 0.15;

/** A quick way out. Fast at first, and back to about walking speed at the end. */
export const dodgeRoll = defineBodyDodge({
    name: 'Dodge Roll',
    description: () =>
        `Roll where you are moving, or towards the cursor when standing still. Attacks miss you for the first ${DODGE_SECONDS} s.\n[[Interrupting]].`,
    icon: 'M12 4 A8 8 0 1 0 20 12 L17 12 A5 5 0 1 1 12 7 L12 10 L18 5.5 L12 1 Z',
    vfx: { pose: 'roll', trail: 'afterimage', ghosts: true },
    category: 'movement',

    windup: 0,
    recovery: SECONDS,
    cooldown: 2,
    moveFactor: 1,
    area: { range: 0.8, arc: toRadians(360) },
    aimBy: 'movement',
    dodges: DODGE_SECONDS,
    interrupts: true,
    values: { distance: 5 },
    carries: {
        by: 'dash',
        speed: (seconds, { distance }) => (distance / SECONDS) * (1.5 - seconds / SECONDS),
        steering: { by: 'moving', speed: 2.5 },
    },
    execute() {},
});
