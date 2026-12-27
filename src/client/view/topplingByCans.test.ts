import { expect, it } from 'vitest';
import { createSmallFight } from '../../../tests/support/smallFight.ts';
import { content } from '../../content/gameContent.ts';
import type { SimEvent } from '../../sim/events.ts';
import { createToppling } from './toppling.ts';

const kind = 'mannequinWaiting';
const at = (x: number, y: number) => ({ kind, position: { x, y } });

it('leaves figures standing that a rolling can never comes near', async () => {
    const { spawn, run, events, control } = createSmallFight();
    const machine = spawn('vendling', [0, 0]);
    machine.facing = 0;
    const hero = spawn('bystander', [5, 0]);
    control(machine, () => ({ skill: 0, aim: { ...hero.position } }));
    const isUse = (event: SimEvent) => event.type === 'skill' && event.skill === 'shakenCan';
    expect(await run(2, () => events.some(isUse))).toBe(true);
    // The can stops at 3.5 and bursts within 1.8 of there. These are 4 m and more from that, and beside its way.
    const rift = { props: [at(8.5, 2), at(8.5, -2), at(8, 3)] };
    const fallen = createToppling(content).update(rift, [], events.filter(isUse), 1);
    expect(fallen.map(({ prop }) => prop)).toEqual([]);
});
