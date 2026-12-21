import type { DamageType, DamageTypeDef } from '../sim/api.ts';
import { burn, charge, chill, openWounds, poison, stagger } from './ailments.ts';

/** What every type of damage is called, looks like, and leaves behind. Tooltips name what it leaves. */
export const damageTypes: Record<DamageType, DamageTypeDef> = {
    physical: {
        name: 'Physical',
        description: 'What weapons deal unless they say otherwise. Armor works against it.',
        theme: { hot: 0xffffff, main: 0xdfe4ee, deep: 0x6a7284 },
        onHit: openWounds,
        ailment: 'wounded',
    },
    kinetic: {
        name: 'Kinetic',
        description: 'Blows and blasts. Armor works against it.',
        theme: { hot: 0xfff6e0, main: 0xffc874, deep: 0x8a5a20 },
        onHit: stagger,
        ailment: 'dazed',
    },
    fire: {
        name: 'Fire',
        theme: { hot: 0xffe9a0, main: 0xff6a14, deep: 0x8a1604 },
        onHit: burn,
        ailment: 'burning',
    },
    cold: {
        name: 'Cold',
        theme: { hot: 0xf0fdff, main: 0x7fd8ff, deep: 0x1a5aa8 },
        onHit: chill,
        ailment: 'chilled',
        statuses: ['frozen'],
    },
    static: {
        name: 'Static',
        theme: { hot: 0xffffff, main: 0xfff06a, deep: 0x8a7410 },
        onHit: charge,
        ailment: 'staticBuildUp',
        statuses: ['shocked'],
        vfx: { explosion: 'lightning' },
    },
    nature: {
        name: 'Nature',
        theme: { hot: 0xf0ffc0, main: 0x8ee03a, deep: 0x2c6a10 },
        onHit: poison,
        ailment: 'poisoned',
    },
    force: {
        name: 'Force',
        theme: { hot: 0xffe0ff, main: 0xe25cff, deep: 0x5a0a78 },
    },
    spirit: {
        name: 'Spirit',
        theme: { hot: 0xf0fff8, main: 0x6affd0, deep: 0x0e6a5a },
    },
};
