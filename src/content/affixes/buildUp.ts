import type { DamageType } from '../../sim/api.ts';
import { defineAffix } from '../defineAffix.ts';

// Buildup: more of the status that one type leaves, from the same hits. It turns what alignment
// reaches into a build. Values are in percent.

const build = (name: string, type: DamageType) =>
    defineAffix({
        name,
        kind: 'prefix',
        family: 'buildUp',
        rollsOn: { weapon: 'any', hands: 'any', head: 'any', waist: 'any' },
        tiers: [{ level: 1, min: 30, max: 30 }],
        stats: (value) => ({ [`${type}BuildUp`]: value / 100 }),
    });

export const sparking = build('Sparking', 'static');
export const smouldering = build('Smouldering', 'fire');
export const frosted = build('Frosted', 'cold');
export const festering = build('Festering', 'nature');
export const lacerating = build('Lacerating', 'physical');
export const jarring = build('Jarring', 'kinetic');
