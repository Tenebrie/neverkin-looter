import type { DamageType } from '../../sim/api.ts';
import { defineAffix } from '../defineAffix.ts';

// Buildup: more of the status that one type leaves, from the same hits. It turns what alignment
// reaches into a build. On a weapon, only the one of the type that it deals on its own. Values are in
// percent.

const build = (name: string, type: DamageType) =>
    defineAffix({
        name,
        kind: 'prefix',
        family: 'buildUp',
        // A try: with `weapon: 'any'`, every weapon can have all of them again.
        rollsOn: { weapon: [type], hands: 'any', head: 'any', waist: 'any' },
        tiers: [
            { level: 1, min: 20, max: 30 },
            { level: 6, min: 31, max: 40 },
            { level: 16, min: 41, max: 50 },
            { level: 26, min: 51, max: 60 },
            { level: 41, min: 61, max: 75 },
        ],
        stats: (value) => ({ [`${type}BuildUp`]: value / 100 }),
    });

export const sparking = build('Sparking', 'static');
export const smouldering = build('Smouldering', 'fire');
export const frosted = build('Frosted', 'cold');
export const festering = build('Festering', 'nature');
export const lacerating = build('Lacerating', 'physical');
export const jarring = build('Jarring', 'kinetic');
export const dazzling = build('Dazzling', 'astral');
