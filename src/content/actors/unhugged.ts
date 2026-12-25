import { chase } from '../../sim/api.ts';
import type { LootRankName } from '../dropTable.ts';
import { defineActor } from '../defineActor.ts';

/** Guards the end of a rift. Nobody ever took it to the hug zone. */
export const unhugged = defineActor({
    title: 'The Unhugged',
    loot: 'boss' satisfies LootRankName,
    model: {
        name: 'unhugged',
        color: 0xd8306a,
        height: 3.8,
        light: { color: 0xff3d78, intensity: 40, range: 12 },
    },
    vfx: {
        death: {
            style: 'heartBurst',
            theme: { hot: 0xffe6f0, main: 0xff5c9a, deep: 0xa01850 },
            radius: 10,
        },
    },
    team: 'monsters',
    unitSize: 1,
    radius: 1.2,
    moveSpeed: 4.2,
    turnSpeed: 5,
    acceleration: 25,
    maxHealth: 1400,
    skills: ['slam', 'eruption'],
    wakeDistance: 13,
    spreads: true,
    heavy: true,
    // Hard to throw around for long, see `composure.ts`.
    stats: { fortitude: 1.5 },
    pushedBy: 0.15,
    // Unless the rift says otherwise, see `bossAlignments.ts`.
    types: { fire: 1 },
    stamina: { amount: 45, regainedPerSecond: 0.5, broken: 'broken' },
    think: chase,
});
