import type { DamageTypeDef, HarmfulType, HealingType, HealingTypeDef } from '../sim/api.ts';
import {
    burn,
    charge,
    chill,
    LIFE,
    openWounds,
    poison,
    regrow,
    stagger,
    starstrike,
} from './ailments.ts';

/** The share of the damage that Life would have dealt which it heals. A guess, to be tuned in play. */
const LIFE_HEALS = 0.1;

/** What every type of damage is called, looks like, and leaves behind. Tooltips name what it leaves. */
export const damageTypes: Record<HarmfulType, DamageTypeDef & { icon: string }> &
    Record<HealingType, HealingTypeDef & { icon: string }> = {
    physical: {
        name: 'Physical',
        // Three slashes.
        icon: 'M2.5 17.5 L13.5 2.5 L15 3.6 L5 19.4 Z M7 21 L19 4.5 L20.6 5.7 L9.8 22.6 Z M1.4 11 L8 2.2 L9.2 3.1 L3 12.4 Z',
        description: 'What weapons deal unless they say otherwise. Armor works against it.',
        theme: { hot: 0xffffff, main: 0xdfe4ee, deep: 0x6a7284 },
        onHit: openWounds,
        ailment: 'wounded',
        buildsUp: 'Bleed',
        vfx: { look: 'physical' },
    },
    kinetic: {
        name: 'Kinetic',
        // A bullet on its way.
        icon: 'M9 6.5 L15 6.5 C19.5 6.5 23 10 23 12 C23 14 19.5 17.5 15 17.5 L9 17.5 Z M11.2 8.7 L11.2 15.3 L12.6 15.3 L12.6 8.7 Z M1 7 L7.2 7 L7.2 9.2 L1 9.2 Z M3 10.9 L7.2 10.9 L7.2 13.1 L3 13.1 Z M1 14.8 L7.2 14.8 L7.2 17 L1 17 Z',
        description: 'Blows and blasts. Armor works against it.',
        theme: { hot: 0xfff6e0, main: 0xffc874, deep: 0x8a5a20 },
        onHit: stagger,
        ailment: 'dazed',
        buildsUp: 'Daze',
        vfx: { look: 'kinetic' },
    },
    fire: {
        name: 'Fire',
        // A flame around another.
        icon: 'M12.5 1 C13 5.5 20 8.5 20 15 A8 8 0 0 1 4 15 C4 11.5 6 9.5 6.6 6.5 C8.2 7.5 9 9 9.2 10.5 C11.5 8.5 12.8 5 12.5 1 Z M12.2 12 C11.6 14.2 8.6 15 8.6 18 A3.5 3.2 0 0 0 15.6 18 C15.6 15.6 13 14.6 12.2 12 Z',
        theme: { hot: 0xffe9a0, main: 0xff6a14, deep: 0x8a1604 },
        onHit: burn,
        ailment: 'burning',
        buildsUp: 'Burn',
        vfx: { look: 'fire' },
    },
    cold: {
        name: 'Cold',
        // A snowflake.
        icon: 'M10.9 10.2 L10.9 6.4 L8.4 4.4 L9.4 2.7 L10.9 3.9 L10.9 1.2 L13.1 1.2 L13.1 3.9 L14.6 2.7 L15.6 4.4 L13.1 6.4 L13 10.2 L16.3 8.3 L16.8 5.1 L18.8 5.1 L18.5 7 L20.8 5.7 L21.9 7.5 L19.5 8.9 L21.4 9.6 L20.4 11.3 L17.4 10.1 L14.1 12 L17.4 13.9 L20.4 12.7 L21.4 14.4 L19.5 15.1 L21.9 16.5 L20.8 18.3 L18.5 17 L18.8 18.9 L16.8 18.9 L16.3 15.7 L13.1 13.8 L13.1 17.6 L15.6 19.6 L14.6 21.3 L13.1 20.1 L13.1 22.8 L10.9 22.8 L10.9 20.1 L9.4 21.3 L8.4 19.6 L10.9 17.6 L11 13.8 L7.7 15.7 L7.2 18.9 L5.2 18.9 L5.5 17 L3.2 18.3 L2.1 16.5 L4.5 15.1 L2.6 14.4 L3.6 12.7 L6.6 13.9 L9.9 12 L6.6 10.1 L3.6 11.3 L2.6 9.6 L4.5 8.9 L2.1 7.5 L3.2 5.7 L5.5 7 L5.2 5.1 L7.2 5.1 L7.7 8.3 Z',
        theme: { hot: 0xf0fdff, main: 0x7fd8ff, deep: 0x1a5aa8 },
        onHit: chill,
        ailment: 'chilled',
        buildsUp: 'Chill',
        statuses: ['frozen'],
        vfx: { look: 'cold' },
    },
    static: {
        name: 'Static',
        // A bolt between two arcs.
        icon: 'M13.6 1 L6.6 13 L11.2 13 L9.6 23 L17.4 10.2 L12.6 10.2 Z M4.6 4.6 L6.2 6 A8.6 8.6 0 0 0 4.4 15.6 L2.5 16.6 A10.8 10.8 0 0 1 4.6 4.6 Z M19.4 19.4 L17.8 18 A8.6 8.6 0 0 0 19.6 8.4 L21.5 7.4 A10.8 10.8 0 0 1 19.4 19.4 Z',
        theme: { hot: 0xffffff, main: 0xfff06a, deep: 0x8a7410 },
        onHit: charge,
        ailment: 'shocked',
        vfx: { look: 'static', explosion: 'lightning' },
    },
    nature: {
        name: 'Nature',
        // A leaf with its vein.
        icon: 'M21.5 2.5 C22.5 13 18 20 10.5 20 C8.8 20 7.4 19.6 6.3 18.8 L3.2 22 L1.6 20.4 L4.8 17.2 C2.2 11 7.5 3.6 21.5 2.5 Z M17 7 L6.8 16.4 L7.7 17.3 Z',
        theme: { hot: 0xf0ffc0, main: 0x8ee03a, deep: 0x2c6a10 },
        onHit: poison,
        ailment: 'poisoned',
        buildsUp: 'Poison',
        vfx: { look: 'nature' },
    },
    force: {
        name: 'Force',
        // A pulse around its middle.
        icon: 'M12 1 A11 11 0 1 0 12.01 1 Z M12 3.6 A8.4 8.4 0 1 1 11.99 3.6 Z M12 7 A5 5 0 1 0 12.01 7 Z',
        theme: { hot: 0xffe0ff, main: 0xe25cff, deep: 0x5a0a78 },
        vfx: { look: 'force' },
    },
    spirit: {
        name: 'Spirit',
        // A ghost.
        icon: 'M12 1.5 C17 1.5 20 5.2 20 10 L20 22 L16.8 19.4 L14.4 22.4 L12 19.4 L9.6 22.4 L7.2 19.4 L4 22 L4 10 C4 5.2 7 1.5 12 1.5 Z M9 8 A1.7 2.2 0 1 0 9.01 8 Z M15 8 A1.7 2.2 0 1 0 15.01 8 Z',
        theme: { hot: 0xf0fff8, main: 0x6affd0, deep: 0x0e6a5a },
        vfx: { look: 'spirit' },
    },
    astral: {
        name: 'Astral',
        // A bright star and two small ones, one of them joined to it.
        icon: 'M9.5 0.5 L11.5 7.5 L18.5 9.5 L11.5 11.5 L9.5 18.5 L7.5 11.5 L0.5 9.5 L7.5 7.5 Z M20 2.1 A2.4 2.4 0 1 0 20.01 2.1 Z M18 16.7 A2.8 2.8 0 1 0 18.01 16.7 Z M12.2 14.0 L15.0 17.3 L16.3 16.2 L13.5 12.9 Z',
        theme: { hot: 0xfff4e0, main: 0xb6b4ff, deep: 0x1b1f6a },
        onHit: starstrike,
        ailment: 'starstruck',
        buildsUp: 'Starstruck',
        vfx: { look: 'astral' },
    },
    life: {
        name: 'Life',
        // A seedling with two leaves.
        icon: 'M11 22.5 L11 13 C5 12.8 1.8 9.4 1.5 3.5 C7.4 3.6 11 6 12 10.2 C13.2 5 16.8 1.8 22.5 1.5 C22.4 8.6 19 12.8 13 13.4 L13 22.5 Z',
        description: `Does nothing to enemies, and heals other allies you hit or aim at by ${LIFE_HEALS * 100}% of the damage it would have dealt. Your own explosions heal you too.`,
        theme: LIFE,
        heals: LIFE_HEALS,
        onHit: regrow,
        ailment: 'regeneration',
        buildsUp: 'Regeneration',
        // The light in it is warm, which tells it from the greens of nature and spirit.
        vfx: { look: 'life', theme: { ...LIFE, hot: 0xffdf9a } },
    },
};
