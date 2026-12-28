import { defineAffix } from '../defineAffix.ts';

/**
 * A barrier that fades more slowly, and so settles higher, but is no sooner back. It multiplies what barrier someone
 * has, and does nothing without any. Values are in percent.
 */
export const sealed = defineAffix({
    name: 'Sealed',
    kind: 'prefix',
    family: 'barrier',
    rollsOn: { waist: 'any', torso: 'any' },
    tiers: [
        { level: 1, min: 20, max: 25 },
        { level: 6, min: 26, max: 35 },
    ],
    stats: (value) => ({ barrierRetention: value / 100 }),
});
