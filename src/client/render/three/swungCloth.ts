import type { Vec2 } from '../../../sim/world.ts';

/**
 * A long piece of cloth, swung around someone and pulled back. Every part of it does what the hand did a little
 * earlier, so the swing runs down its length and the tip comes last, as with a whip.
 */
export interface SwungCloth {
    /** What it is aimed at, in radians, and how far it reaches. */
    facing: number;
    radius: number;
    /** 1 to the right, or -1. */
    turn: 1 | -1;
    /** How long after the hand its tip does the same, in seconds. */
    lag: number;
    /** How far to the side it begins, and how far past the aim it ends, in radians. `speed` is how soon. */
    swing: { from: number; past: number; speed: number };
    /** When the hand begins to pull it home, and how long that takes, in seconds. */
    pull: { after: number; takes: number };
}

/** How far it is thrown out as it begins, and how much is still out at the end. */
const COILED = 0.55;
const HOME = 0.15;
/** How high it hangs at its tip, and how much higher the middle is thrown. */
const TIP_HEIGHT = 0.95;
const LIFT = 0.22;

/** Where a part of it is, from 0 at the hand to 1 at the tip, this long after the swing began. */
export function getClothPoint(
    { facing, radius, turn, lag, swing, pull }: SwungCloth,
    { position, hand }: { position: Readonly<Vec2>; hand: readonly [number, number, number] },
    part: number,
    seconds: number,
): readonly [number, number, number] {
    const then = Math.max(0, seconds - lag * part);
    const left = Math.exp(-swing.speed * then);
    const angle = facing + turn * (swing.past - (swing.from + swing.past) * left);
    const thrown = 1 - (1 - COILED) * Math.exp(-swing.speed * 1.4 * then);
    const pulled = Math.min(1, Math.max(0, (then - pull.after) / pull.takes));
    const out = radius * part * thrown * (1 - (1 - HOME) * pulled * pulled);
    // Held in the hand, and free of it soon after.
    const free = 1 - (1 - part) ** 2;
    const [x, y, z] = hand;
    const arched = Math.sin(part * Math.PI) * LIFT * (1 + pulled);
    return [
        x + (position.x + Math.cos(angle) * out - x) * free,
        y + (TIP_HEIGHT - y) * free + arched,
        z + (position.y + Math.sin(angle) * out - z) * free,
    ];
}
