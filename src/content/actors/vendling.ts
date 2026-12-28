import { keepDistance, takeCareFirst } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';

/**
 * A vending machine that has grown an eye. It keeps out of the fight, hands out drinks to those in it, and rolls
 * shaken ones at everyone else. Slow, and with hardly anything to say for itself once someone gets to it.
 */
export const vendling = defineActor({
    name: 'Vendling',
    model: { name: 'vendling', color: 0xc9beaa, height: 1.5 },
    team: 'monsters',
    unitSize: [1, 2],
    radius: 0.5,
    moveSpeed: 2.9,
    acceleration: 20,
    maxHealth: 65,
    types: { kinetic: 1 },
    skills: ['shakenCan', 'refreshments'],
    spreads: true,
    think: takeCareFirst('refreshments', keepDistance(6)),
    react: { allyDamaged: (ctx) => ctx.give(ctx.self, 'askedFor') },
});
