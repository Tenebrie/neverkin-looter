import type { Actor, SkillContext } from '../../sim/api.ts';
import { defineWeaponSkill } from '../defineWeaponSkill.ts';
import { BESIDE, CUT, cutBeside, isTied, SILK_THEME } from '../ribbons.ts';

const LIGHTS = 2;
/** The ribbons that a light attack ties, and a heavy one. */
const TIES = { light: 1, heavy: 2 } as const;

/** Ties so many ribbons to those just hit: first to whoever has none, and of those to the furthest. */
function tieRibbons(ctx: SkillContext, targets: readonly Actor[], count: number): void {
    const { x, y } = ctx.user.position;
    const rank = (one: Actor) =>
        Math.hypot(one.position.x - x, one.position.y - y) - (isTied(ctx, one) ? 100 : 0);
    const ranked = targets
        .filter(({ health }) => health > 0)
        .map((target) => ({ target, rank: rank(target) }))
        .toSorted((a, b) => b.rank - a.rank);
    if (ranked.length === 0) return;
    for (let tied = 0; tied < count; tied++) {
        const one = ranked[tied % ranked.length];
        if (one) ctx.tie('held', ctx.user, one.target);
    }
}

/** One, two… and three. The ribbon hangs on whatever is in her hands, or flies along with what she shoots. */
export const ribbonLash = defineWeaponSkill('ribbonLash', 'needle', {
    name: 'Ribbon Lash',
    description: ({ beside }, style) => {
        const splash = `The ribbon of a light one also cuts others right next to whoever it hits, for ${Math.round(beside * 100)}% of the damage.\n`;
        return `${style === 'shot' ? splash : ''}Hitting anyone ties a ribbon to them, or two with a [[Heavy Attack]], first to those without one.`;
    },
    // A whip of silk, with a point at its end.
    icon: 'M2 20.5 L6 16.5 L8 18.5 L4 22.5 Z M7 15.5 C5 9 12 8.5 13 12 C14 15.5 19 15 18.5 9.5 C18.2 6.5 16 4.5 13 3 L21.5 1.5 L20 9 C20.5 16.5 13 19 11 13.5 C10.3 11.6 8.4 12.5 9 15.5 Z',
    styles: {
        // A blade, and a ribbon that hangs from its tip.
        swing: {
            icon: 'M2 20.6 L5 17.6 L3.4 16 L4.8 14.6 L9.4 19.2 L8 20.6 L6.4 19 L3.4 22 Z M7 15.4 Q12.5 10.5 14 2 Q18.5 9.5 8.6 17 Z M15.6 2 C21 2.6 23.6 6 21 9.6 C19 12.4 16.6 13 18 16 C19 18.2 21.4 19 23 21.6 C18.6 21.4 14.6 19 14.8 15.4 C15 12 18.6 10.6 19 8 C19.3 5.6 17.6 4 15.6 2 Z',
        },
        // A thin blade that points up, with a ribbon wound around it.
        thrust: {
            icon: 'M21.5 1.5 L20.4 5 L18 7.4 L16.6 6 L19 3.4 Z M15.4 7.2 L16.8 8.6 L13.4 12 L12 10.6 Z M10.8 11.8 L12.2 13.2 L7.6 17.8 L8.6 18.8 L7.2 20.2 L6 19 L3.4 21.6 L2.4 20.6 L5 18 L3.8 16.8 L5.2 15.4 L6.2 16.4 Z M10 4 C14.6 3 18 8 21.6 8.6 C22.6 13 17.4 13.4 14.8 13.4 C15.6 16.4 14.2 19.6 10.4 22.4 C12 18.8 11.6 16.6 9.8 14.6 C8 12.4 8.6 10.8 12 11.6 C15.6 12.4 18.8 12 19 10.4 C15.6 9.6 14 6 10 4 Z',
        },
    },
    theme: SILK_THEME,
    vfx: { isCloth: true, ribbons: TIES.light, variants: CUT },
    heavyVfx: { isCloth: true, ribbons: TIES.heavy, variants: CUT },
    category: 'basic',

    scales: { damage: 'attack' },
    adds: { damage: { spell: 0.15 } },
    pace: { windup: 0.3, recovery: 0.32 },
    combo: { lights: LIGHTS, buff: 'beat' },
    values: { damage: 0.57, ...BESIDE },
    onHit(ctx, { targets, isFirst, isHeavy, isShot }) {
        for (const target of targets) {
            if (isShot && !isHeavy) cutBeside(ctx, target);
            else ctx.show(target.position, 0.7, { variant: 'cut' });
        }
        if (isFirst) tieRibbons(ctx, targets, isHeavy ? TIES.heavy : TIES.light);
    },
});
