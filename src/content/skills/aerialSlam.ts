import type { BuffDef } from '../../sim/api.ts';
import { defineWeaponSkill } from '../defineWeaponSkill.ts';
import { toVector } from '../direction.ts';
import { forBriar } from '../forestLook.ts';
import { gainSap } from '../treeSap.ts';

const LIGHTS = 2;
/** Seconds that each push takes. */
const SECONDS = { nudge: 0.08, push: 0.15, knock: 0.35 } as const;

/** How many light attacks she has made in a row. Hidden, as her weapon already shows it. */
export const rhythm: BuffDef = { seconds: 1.6, maxStacks: LIGHTS };

/** Two quick attacks with whatever is in her hands, and then a heavy one that throws everyone up. */
export const aerialSlam = defineWeaponSkill('aerialSlam', 'spear', {
    name: 'Aerial Slam',
    description: ({ sap, heavySap, beside }, style) => {
        const isShot = style === 'shot';
        const splash = `Light attacks also deal ${Math.round(beside * 100)}% of their damage to others right next to the target.\n`;
        return `${isShot ? splash : ''}A [[Heavy Attack]] leaves enemies Airborne${isShot ? ' and pushes them back' : ''}.\nGain ${sap} [[Tree Sap]] if it hits, or ${heavySap} with a [[Heavy Attack]].`;
    },
    // A spear.
    icon: 'M2 20.5 L14 8.5 L12.5 7 L22 2 L17 11.5 L15.5 10 L3.5 22 Z',
    styles: {
        // A blade, and where it has been.
        swing: {
            icon: 'M3.5 22 L2 20.5 L6 16.5 L4.3 14.8 L5.8 13.3 L10.7 18.2 L9.2 19.7 L7.5 18 Z M8 14 Q15 9 16 2 Q22.5 9 10 16 Z M19 2 Q25 11 14 18 Q21 11 19 2 Z',
        },
        // A thorn on its way, and the leaves it left behind.
        shot: {
            name: 'Aerial Volley',
            icon: 'M22.5 1.5 L15.5 14 Q13 14.5 11.5 12.5 Q9.5 11 10 8.5 Z M9.5 11 Q9 4.5 2 5 Q3 11.5 9.5 11 Z M13 14.5 Q19.5 15 19 22 Q12.5 21 13 14.5 Z M10 13 L11.2 14.2 L3.4 22 L2 20.6 Z',
        },
    },
    ...forBriar('basic'),
    vfx: { variants: { splash: { explosion: 'pop' } } },

    scales: { damage: 'weapon' },
    adds: { damage: { spell: 0.15 }, sap: { spell: 0.006 }, heavySap: { spell: 0.018 } },
    pace: { windup: 0.26, recovery: 0.28 },
    combo: { lights: LIGHTS, buff: 'rhythm' },
    values: {
        ...{ damage: 0.45, sap: 5, heavySap: 10 },
        // What a light shot deals to others this close to whoever it hits, as a share.
        ...{ beside: 0.5, radius: 1.2 },
        // How far a light swing, a heavy one and a heavy shot push.
        ...{ nudge: 0.3, push: 0.4, knock: 1.5 },
    },
    onHit(ctx, { targets, isFirst, isHeavy, isShot, facing }) {
        const { damage, sap, heavySap, beside, radius, nudge, push, knock } = ctx.values;
        if (isFirst) gainSap(ctx, isHeavy ? heavySap : sap, [true]);
        for (const target of targets) {
            if (isHeavy) {
                const by = toVector(facing, isShot ? knock : push);
                ctx.push(target, by, isShot ? SECONDS.knock : SECONDS.push);
                ctx.give(target, 'airborne');
            } else if (isShot) {
                // Whoever was aimed at has had theirs.
                const options = { spares: target, variant: 'splash' };
                void ctx.explode(target, radius, damage * beside, options);
            } else {
                ctx.push(target, toVector(facing, nudge), SECONDS.nudge, { interrupts: false });
            }
        }
    },
});
