import { defineAffix } from '../defineAffix.ts';

// What a real saddle always has, see `highHorse.ts`. They roll on nothing else.

const rollsOn = { back: ['saddle'] } as const;

export const heavySaddle = defineAffix({
    name: 'Heavy',
    kind: 'prefix',
    family: 'heavySaddle',
    rollsOn,
    tiers: [{ level: 1, min: 20, max: 20 }],
    stats: (value) => ({ movementSpeed: -value / 100 }),
    details: 'The saddle is heavy',
});

export const ofTheHighSeat = defineAffix({
    name: 'of the High Seat',
    kind: 'suffix',
    family: 'highSeat',
    rollsOn,
    tiers: [{ level: 1, min: 50, max: 50 }],
    describe: (value) => `Your [[Rider]] gains ${value}% more [[Area of Effect]]`,
    details: 'For all abilities',
    forRider: (value) => ({ areaOfEffect: value / 100 }),
});

export const ofTheCharge = defineAffix({
    name: 'of the Charge',
    kind: 'suffix',
    family: 'charge',
    rollsOn,
    tiers: [{ level: 1, min: 1, max: 1 }],
    describe: (value) =>
        `Your [[Rider]] deals ${value}% [[more]] damage for each 1% of your [[Move Speed]]`,
    details: 'All of your move speed counts: 100%, and what adds to it or takes from it',
    forRider: (value, { pace }) => ({ moreDamage: value * pace }),
});
