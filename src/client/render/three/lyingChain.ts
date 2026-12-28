import type * as THREE from 'three/webgpu';

// Keeps what hangs down someone's back, such as a tail, on top of their clothes, whatever those are.

/** How far each link is turned back from straight down, in radians. */
export type ChainRest = number[];

export interface LyingChainOptions {
    /** Where it begins, behind and above the middle of the hips. */
    root: { back: number; up: number };
    /** How long each link is, and how far it reaches to either side. */
    links: readonly { long: number; half: number }[];
    /** How far it stays above what it lies on, in metres. */
    above: number;
}

/** Points on cloth are this far apart, about, so that what is beside a link may still reach under it. */
const BETWEEN = 0.07;
/** How much further than its own end a link looks ahead, so that the next one begins above the clothes. */
const AHEAD = 1.5;
/** Never further than this, which is well above level. */
const MOST = 2;
/** How soon it is lifted, and how soon it sinks again, per second. */
const SPEED = { up: 60, down: 9 };

/**
 * A chain of stiff links that each hang where they are wanted, or higher if any point of the clothes under them would
 * come through otherwise. Returns the angles, which are the same array every time.
 */
export function createLyingChain({ root, links, above }: LyingChainOptions) {
    const lifted: number[] = links.map(() => 0);
    const angles: ChainRest = links.map(() => 0);
    let isPlaced = false;
    return (
        wanted: Readonly<ChainRest>,
        points: readonly THREE.Vector3[],
        step: number,
    ): Readonly<ChainRest> => {
        let { back, up } = root;
        for (const [index, { long, half }] of links.entries()) {
            let least = 0;
            // By index, and without arrays or `Math.hypot`, as this runs for all of the clothes in every frame, and what these
            // make would be garbage.
            for (let at = 0; at < points.length; at++) {
                const point = points[at];
                if (!point) continue;
                const { x, y, z } = point;
                if (x > -0.02 || Math.abs(z) > half + BETWEEN) continue;
                const out = -x - back;
                const down = up - y;
                const away = Math.sqrt(out * out + down * down);
                if (away < above * 1.5 || away > long * AHEAD || (down < 0 && out < 0.03)) continue;
                least = Math.max(least, Math.atan2(out, down) + Math.asin(above / away));
            }
            const was = lifted[index] ?? 0;
            const speed = least > was ? SPEED.up : SPEED.down;
            const now = was + (least - was) * (isPlaced ? 1 - Math.exp(-step * speed) : 1);
            lifted[index] = Math.min(MOST, now);
            const angle = Math.max(wanted[index] ?? 0, lifted[index]);
            angles[index] = angle;
            back += Math.sin(angle) * long;
            up -= Math.cos(angle) * long;
        }
        isPlaced = true;
        return angles;
    };
}
