import type { ModelLight } from '../renderer.ts';
import type { PlacedLight } from './lightPool.ts';
import { createSpring } from './spring.ts';

/** Seconds for most of the way from someone's own light to the one that they carry, and back. */
const FADE_SECONDS = 0.35;
/** Less than this of either isn't there. */
const LEAST = 0.004;
/**
 * Where a light hangs: ahead of the right hip, as far as it seems from above. It shines from higher than that, or the ground right
 * below it would be white and everything else dark.
 */
const HANGS = { ahead: 0.3, aside: 0.45, above: 2.7 };
/** How it swings behind whoever carries it, in metres. Slow and little, as the whole ground goes along with it. */
const SWING = { frequency: 1.1, damping: 0.4, perSpeed: 1.1, most: 0.14 };

/** Whoever shines, as they are drawn. */
interface Bearer {
    x: number;
    z: number;
    facing: number;
    /** With their size in it. */
    height: number;
}

const mixValue = (from: number, to: number, part: number) => from + (to - from) * part;
function mixColor(from: number, to: number, part: number): number {
    const mixed = [16, 8, 0].map(
        (shift) => Math.round(mixValue((from >> shift) & 255, (to >> shift) & 255, part)) << shift,
    );
    return mixed.reduce((sum, one) => sum | one, 0);
}

/**
 * The one light of someone: what their body shines with, or what they carry instead, which comes and goes softly and swings with
 * them. One rather than two, as only a few of them can shine at once.
 */
export function createCarriedLight() {
    /** How far it has come from their own light to the other, from 0 to 1. */
    let part: number | undefined;
    let last: ModelLight | undefined;
    let before: { x: number; z: number } | undefined;
    const swing = {
        x: createSpring(SWING.frequency, SWING.damping, SWING.most),
        z: createSpring(SWING.frequency, SWING.damping, SWING.most),
    };
    return (
        own: ModelLight | undefined,
        carried: ModelLight | undefined,
        { x, z, facing, height }: Bearer,
        step: number,
    ): PlacedLight | undefined => {
        const goal = carried ? 1 : 0;
        // Whoever comes into view with it had it before.
        part = goal + ((part ?? goal) - goal) * Math.exp(-step / FADE_SECONDS);
        if (Math.abs(part - goal) < LEAST) part = goal;
        last = carried ?? (part > 0 ? last : undefined);
        const moved = before && step > 0 ? { x: x - before.x, z: z - before.z } : { x: 0, z: 0 };
        before = { x, z };
        const above = { x, z, height: height + 1.5 };
        if (!last) return own && { ...own, ...above };
        // Further in a frame than anyone runs is being put somewhere else.
        const isRunning = Math.hypot(moved.x, moved.z) < 1;
        const push = (by: number) => (isRunning && step > 0 ? (-by / step) * SWING.perSpeed : 0);
        const swung = {
            x: swing.x.update(0, push(moved.x), step),
            z: swing.z.update(0, push(moved.z), step),
        };
        const [cos, sin] = [Math.cos(facing), Math.sin(facing)];
        const from = own ?? { ...last, intensity: 0 };
        return {
            color: mixColor(from.color, last.color, part),
            intensity: mixValue(from.intensity, last.intensity, part),
            range: mixValue(from.range, last.range, part),
            x: x + (cos * HANGS.ahead - sin * HANGS.aside + swung.x) * part,
            z: z + (sin * HANGS.ahead + cos * HANGS.aside + swung.z) * part,
            height: mixValue(above.height, height + HANGS.above, part),
        };
    };
}
