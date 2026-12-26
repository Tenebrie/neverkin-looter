import type { Vec2 } from '../sim/api.ts';

// What her two lashes share.

export const LASH_RANGE = 5.2;
/** Further away than this share of it, it is the tip that hits. */
const TIP = 0.6;
export const THIRD_DAMAGE = 0.8;
export const THIRD_ADDS = { spell: 0.2 } as const;

export const LASH_ICON =
    'M2 20.5 L6 16.5 L8 18.5 L4 22.5 Z M7 15.5 C5 9 12 8.5 13 12 C14 15.5 19 15 18.5 9.5 C18.2 6.5 16 4.5 13 3 L21.5 1.5 L20 9 C20.5 16.5 13 19 11 13.5 C10.3 11.6 8.4 12.5 9 15.5 Z';

export const isAtTip = (from: Vec2, to: Vec2): boolean =>
    Math.hypot(to.x - from.x, to.y - from.y) >= LASH_RANGE * TIP;

export const describeTip = (damage: number, tip: number): number => +(damage * tip).toFixed(1);
