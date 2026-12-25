import { defineAffix } from '../defineAffix.ts';

// Honse. As many as an item can have, see `honseMask.ts`, and none of them does anything.

const defineHonse = (kind: 'prefix' | 'suffix', family: string) =>
    defineAffix({
        name: kind === 'prefix' ? 'Honse' : 'of Honse',
        kind,
        family,
        rollsOn: { head: ['honse'] },
        tiers: [{ level: 1, min: 1, max: 1 }],
        describe: () => 'Honse',
    });

export const honse1 = defineHonse('prefix', 'honse1');
export const honse2 = defineHonse('prefix', 'honse2');
export const honse3 = defineHonse('prefix', 'honse3');
export const honse4 = defineHonse('suffix', 'honse4');
export const honse5 = defineHonse('suffix', 'honse5');
export const honse6 = defineHonse('suffix', 'honse6');
