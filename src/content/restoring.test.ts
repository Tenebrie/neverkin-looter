import { expect, it } from 'vitest';
import { createSmallFight } from '../../tests/support/smallFight.ts';
import { getVesselAmount, getVesselSize } from '../sim/actorStats.ts';
import { getActorDef } from '../sim/content.ts';
import { content } from './gameContent.ts';

it.each(['warden', 'hexdealer', 'dancer'] as const)(
    'fills up what the skills of a %s cost, and nothing more',
    async (kind) => {
        const { spawn, simulation, run } = createSmallFight();
        const actor = spawn(kind, [0, 0]);
        const { vessel } = getActorDef(content, actor);
        if (!vessel) throw new Error('Nothing to fill');
        // Ribbons are put on with the first tick.
        await run(0.1);
        simulation.interventions.restore(actor);
        const once = getVesselAmount(vessel, actor);
        expect(once).toBe(getVesselSize(content, actor));
        simulation.interventions.restore(actor);
        expect(getVesselAmount(vessel, actor)).toBe(once);
        const counts = vessel.buffs.map((buff) => actor.buffs[buff]?.stacks ?? 0);
        expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    },
);
