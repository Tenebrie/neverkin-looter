import type { Vec2 } from '../../../sim/world.ts';

/**
 * A long piece of cloth, swung around someone by one end. Every part of it does what the hand did a little earlier, so the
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
    /** How far up it begins, in radians, if it comes down on the ground rather than round from the side. */
    over?: number;
    /** For how long it is swung, in seconds, before all but the end in the hand begins to sink. */
    swung: number;
}

/** How far it is thrown out as it begins. */
const COILED = 0.45;
/** How high it hangs, how much higher its middle is thrown, and how fast it sinks once it is slow, in metres. */
const HEIGHT = 1;
const LIFT = 0.2;
const SINKING = 0.9;
/** How fast it still drifts on in the end, in radians per second. */
const DRIFT = 0.22;

/** From 0 to 1, without a jolt at either end. */
const swingOut = (value: number) => 1 - (1 + value) * Math.exp(-value);

/** Where a part of it is, from 0 at the hand to 1 at the tip, this long after the swing began. */
export function getClothPoint(
    { facing, radius, turn, lag, swing, over = 0, swung: until }: SwungCloth,
    { position, hand }: { position: Readonly<Vec2>; hand: readonly [number, number, number] },
    part: number,
    seconds: number,
): readonly [number, number, number] {
    const then = Math.max(0, seconds - lag * part);
    const swung = swingOut(swing.speed * then);
    const angle = facing + turn * ((swing.from + swing.past) * swung - swing.from + DRIFT * then);
    const length = radius * part * (COILED + (1 - COILED) * swingOut(swing.speed * 1.3 * then));
    const raised = over * (1 - swung);
    const out = length * Math.cos(raised);
    const [x, y, z] = hand;
    // Its end stays in the hand, and further out it goes where it was thrown.
    const free = 1 - (1 - part) ** 2;
    const sunk = SINKING * part * Math.max(0, seconds - until) ** 2;
    return [
        x + (position.x + Math.cos(angle) * out - x) * free,
        Math.max(
            0.1,
            y +
                (HEIGHT - y) * free +
                Math.sin(part * Math.PI) * LIFT +
                length * Math.sin(raised) -
                sunk,
        ),
        z + (position.y + Math.sin(angle) * out - z) * free,
    ];
}
