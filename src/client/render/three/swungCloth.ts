import type { Vec2 } from '../../../sim/world.ts';

/**
 * A long piece of cloth, swung around someone and let go. Every part of it does what the hand did a little earlier, so the
 * swing runs down its length and the tip comes last, as with a whip.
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
    /** For how long it is held, in seconds. After that it stays where it was thrown, whatever the hand does next. */
    held: number;
}

/** How far it is thrown out as it begins. */
const COILED = 0.45;
/** How high it hangs, how much higher its middle is thrown, and how fast it sinks once it is slow, in metres. */
const HEIGHT = 1;
const LIFT = 0.2;
const SINKING = 0.9;
/** How fast it still drifts on in the end, in radians per second. */
const DRIFT = 0.22;
/** How far ahead of whoever threw it it hangs, once the hand has let go. */
const AHEAD = 0.42;

/** From 0 to 1, without a jolt at either end. */
const swingOut = (value: number) => 1 - (1 + value) * Math.exp(-value);
const smooth = (value: number) => value * value * (3 - 2 * value);

/** Where a part of it is, from 0 at the hand to 1 at the tip, this long after the swing began. */
export function getClothPoint(
    { facing, radius, turn, lag, swing, held }: SwungCloth,
    { position, hand }: { position: Readonly<Vec2>; hand: readonly [number, number, number] },
    part: number,
    seconds: number,
): readonly [number, number, number] {
    const then = Math.max(0, seconds - lag * part);
    const swung = swingOut(swing.speed * then);
    const angle = facing + turn * ((swing.from + swing.past) * swung - swing.from + DRIFT * then);
    const out = radius * part * (COILED + (1 - COILED) * swingOut(swing.speed * 1.3 * then));
    const letGo = smooth(Math.min(1, seconds / held));
    const [x, y, z] = [
        hand[0] + (position.x + Math.cos(facing) * AHEAD - hand[0]) * letGo,
        hand[1] + (HEIGHT - hand[1]) * letGo,
        hand[2] + (position.y + Math.sin(facing) * AHEAD - hand[2]) * letGo,
    ];
    // Close to the hand it goes where that is, and soon after where it was thrown.
    const free = 1 - (1 - part) ** 2;
    const sunk = SINKING * part * Math.max(0, seconds - held) ** 2;
    return [
        x + (position.x + Math.cos(angle) * out - x) * free,
        Math.max(0.1, y + (HEIGHT - y) * free + Math.sin(part * Math.PI) * LIFT - sunk),
        z + (position.y + Math.sin(angle) * out - z) * free,
    ];
}
