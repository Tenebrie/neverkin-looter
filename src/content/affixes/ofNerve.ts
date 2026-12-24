import { defineAffix } from '../defineAffix.ts';
import { LOW_HEALTH } from '../gameWords.ts';

/** State: faster when it matters. */
export const ofNerve = defineAffix({
    name: 'of Nerve',
    kind: 'suffix',
    family: 'nerve',
    rollsOn: {
        torso: 'any',
        waist: 'any',
        head: 'any',
        back: 'any',
        legs: 'any',
        feet: 'any',
        hooves: 'any',
    },
    tiers: [{ level: 1, min: 10, max: 10 }],
    grows: true,
    when: {
        text: 'Gain {stat} while on [[low health]]',
        holds: ({ health }) => health < LOW_HEALTH,
        stats: (value) => ({ haste: value }),
    },
});
