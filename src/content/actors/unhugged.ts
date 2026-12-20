import { chase } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';

/** Guards the end of a rift. Nobody ever took it to the hug zone. */
export const unhugged = defineActor({
    title: 'The Unhugged',
    look: {
        color: 0xd8306a,
        height: 3.2,
        arms: true,
        farewell: {
            effect: 'heartBurst',
            palette: { hot: 0xffe6f0, main: 0xff5c9a, deep: 0xa01850 },
            radius: 10,
        },
        light: { color: 0xff3d78, intensity: 40, range: 12 },
    },
    team: 'monsters',
    radius: 1.2,
    moveSpeed: 3.4,
    acceleration: 25,
    maxHealth: 1400,
    skills: ['slam', 'eruption'],
    wakeDistance: 13,
    spreads: true,
    heavy: true,
    stamina: { amount: 45, regainedPerSecond: 0.5, broken: 'broken' },
    think: chase,
});
