import { definePlayerSkill, toRadians } from '../defineSkill.ts';
import { forBriar } from '../forestLook.ts';
import { describeStrike, MELEE_STRIKE } from './aerialSlam.ts';

/** What Aerial Slam is with a weapon that has no point: wider, but not as far. */
export const aerialCut = definePlayerSkill({
    name: 'Aerial Slam',
    description: ({ damage, sap }) =>
        describeStrike('Swing at everyone in front of you', damage, sap),
    // A blade, and where it has been.
    icon: 'M3.5 22 L2 20.5 L6 16.5 L4.3 14.8 L5.8 13.3 L10.7 18.2 L9.2 19.7 L7.5 18 Z M8 14 Q15 9 16 2 Q22.5 9 10 16 Z M19 2 Q25 11 14 18 Q21 11 19 2 Z',
    ...forBriar('basic'),
    vfx: { cast: 'slash', pose: 'slash' },

    needs: 'melee',
    ...MELEE_STRIKE,
    area: { range: 3.6, arc: toRadians(90) },
});
