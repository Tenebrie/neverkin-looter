import { defineAffix } from '../../sim/api.ts';

/** State: stronger when it matters. Values are in percent. */
export const ofNerve = defineAffix({
    name: 'of Nerve',
    kind: 'suffix',
    family: 'nerve',
    rollsOn: ['torso', 'waist', 'head', 'back', 'legs', 'feet', 'hooves'],
    tiers: [{ level: 1, min: 15, max: 15 }],
    when: {
        text: 'Gain {stat} while on [[low health]].',
        holds: ({ health }) => health < 0.5,
        stats: (value) => ({ increased: value / 100, haste: 0.1 }),
    },
});
