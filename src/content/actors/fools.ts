import type { ActorDef, BuffDef } from '../../sim/api.ts';
import { chase } from '../../sim/api.ts';
import { defineActor } from '../defineActor.ts';

/** How long one stands there, unless somebody is quicker. */
export const FOOL_SECONDS = 2;
const HEALTH = 60;

/** A picture of a Hexdealer on a dying screen. It only stands there and is hit, see `theFool`. */
const defineFool = (name: 'witch' | 'witchMan' | 'witchEnby') =>
    defineActor({
        name: 'The Fool',
        model: { name, color: 0xa868ff, height: 2 },
        team: 'players',
        unplayed: true,
        radius: 0.4,
        fixed: true,
        moveSpeed: 0,
        acceleration: 0,
        maxHealth: HEALTH,
        skills: [],
        // Only to look at whoever is closest.
        think: chase,
    });

export const fools = {
    foolWoman: defineFool('witch'),
    foolMan: defineFool('witchMan'),
    foolEnby: defineFool('witchEnby'),
} satisfies Record<string, ActorDef>;

export const FOOL_KINDS = { female: 'foolWoman', male: 'foolMan', nonbinary: 'foolEnby' } as const;

export const foolBuffs = {
    /** It has this from the start, and is gone once it has taken all its health. */
    fading: {
        theme: { hot: 0xffffff, main: 0xb48cff, deep: 0x2c1170 },
        vfx: { glows: true, tints: true, mark: 'static' },
        wear: HEALTH / FOOL_SECONDS,
    },
} satisfies Record<string, BuffDef>;
