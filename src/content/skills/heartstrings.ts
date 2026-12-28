import { shadeTheme } from '../shadeTheme.ts';
import type { SkillContext, TieInUse } from '../../sim/api.ts';
import { defineWeaponSkill } from '../defineWeaponSkill.ts';
import {
    BESIDE,
    costsRibbon,
    CUT,
    cutBeside,
    findAlong,
    getFarEnds,
    listSpendable,
    SILK_THEME,
} from '../ribbons.ts';

type Values = { cut: number; torn: number };

/** Pulls home the ribbon that ends closest to where she aims, straight through whoever stands in its way. */
function pullHome(ctx: SkillContext, { cut, torn }: Values): void {
    const { user, aim } = ctx;
    const measure = (tie: TieInUse) =>
        // A partner is let go of last, wherever they are.
        (tie.kind === 'waltz' ? 1000 : 0) +
        Math.min(
            ...getFarEnds(tie, user).map(({ position }) =>
                Math.hypot(position.x - aim.x, position.y - aim.y),
            ),
        );
    const [tie] = listSpendable(ctx).sort((a, b) => measure(a) - measure(b));
    if (!tie) return;
    const far = getFarEnds(tie, user);
    const hits = { by: 'body', damage: cut, met: new Set<number>(), unforeseen: true } as const;
    const met = new Set(
        far.flatMap(({ position }) => findAlong(ctx, position, user.position, hits)),
    );
    for (const target of met) {
        const isHeld = far.some(({ actor }) => actor?.id === target.id);
        ctx.show(target.position, 0.9, { variant: 'cut', unforeseen: true });
        void ctx.damage(target, cut + (isHeld ? torn : 0), { direct: true, unforeseen: true });
    }
    ctx.untie(tie, { snaps: true });
}

/** One ribbon after another, each pulled home by an attack with whatever is in her hands. */
export const heartstrings = defineWeaponSkill('heartstrings', 'needle', {
    name: 'Heartstrings',
    description: ({ cut, torn, beside }, style) =>
        `${style === 'shot' ? `It also deals ${Math.round(beside * 100)}% of that to others right next to the target.\n` : ''}Hold to keep attacking. Each attack pulls home the ribbon closest to the cursor, which deals ${cut} damage to everyone on its way, and another ${torn} to whoever it was tied to.\nCosts a ribbon that is out.`,
    // A heart, and the thread that comes out of it.
    icon: 'M9 5.2 C10.4 1.6 16.6 2 16.6 7 C16.6 11 12.4 14 9 17 C5.6 14 1.4 11 1.4 7 C1.4 2 7.6 1.6 9 5.2 Z M10.6 17 L12 15.6 C14.6 18.4 17 14.6 19 16.4 C21 18.2 19.4 20.6 22.6 21.4 L22.2 23.2 C17.4 22.4 19 19 17.8 18 C16.4 17 14 21 10.6 17 Z',
    theme: shadeTheme(SILK_THEME, { hue: 10, light: 0.02 }),
    vfx: { isCloth: true, variants: CUT },
    category: 'secondary',

    scales: { damage: 'attack', cut: 'attack', torn: 'attack' },
    adds: { cut: { spell: 0.3 } },
    pace: { windup: 0.12, recovery: 0.28 },
    combo: 'light',
    values: { damage: 0.25, cut: 0.6, torn: 0.1, ...BESIDE },
    ...costsRibbon,
    onStart: (ctx) => pullHome(ctx, ctx.values),
    onHit(ctx, { targets, isShot }) {
        if (isShot) for (const target of targets) cutBeside(ctx, target);
    },
});
