import type * as THREE from 'three/webgpu';
import { fwidth, sign, uv, vec2 } from 'three/tsl';
import { ramp } from './colorRamp.ts';

/** How wide the rounded edge of a board is, in metres of a kit. Wider than a real one, or nobody would see it. */
const ROUND = 0.024;
/** How far it leans out. 1 is 45 degrees. */
const LEAN = 0.8;
/** Feet and weather rub the corner pale where it begins, and it gets a little darker right at the gap. */
const RIM = 0.3;
const GAP = { dark: 0.25, wide: 0.006 };

/**
 * What a flat board lacks to look like a thick one: edges that lean out into the gap beside it, rubbed pale, and dark along
 * that gap. `edges` is how far a point is, in metres, from its side with the smaller `v`, from that with the larger one, and
 * from its nearer end, which is negative for the one with the smaller `u`. `slope` goes with the relief of its surface.
 */
export function roundEdges(edges: THREE.Node<'vec3'>) {
    // Where a pixel is wider than an edge, it shows as little of it as the edge takes up, so that nothing flickers.
    const pixel = fwidth(uv()).length();
    const show = (wide: number) => {
        const reach = pixel.max(wide);
        return { reach, much: reach.reciprocal().mul(wide) };
    };
    const { reach, much } = show(ROUND);
    const near = edges.abs().div(reach).oneMinus().clamp(0, 1);
    const [low, high, end] = [near.x, near.y, near.z].map((one) =>
        ramp(0, 0.4, one).mul(much).mul(LEAN),
    ) as [THREE.Node<'float'>, THREE.Node<'float'>, THREE.Node<'float'>];
    const toGap = edges.x.min(edges.y).min(edges.z.abs());
    const nearest = toGap.div(reach).oneMinus().clamp(0, 1);
    const rim = ramp(0, 0.4, nearest)
        .mul(ramp(1, 0.5, nearest))
        .mul(much)
        .mul(RIM);
    const gap = show(GAP.wide);
    const dark = toGap.div(gap.reach).oneMinus().clamp(0, 1).mul(gap.much).mul(GAP.dark);
    return {
        slope: vec2(end.mul(sign(edges.z)), high.sub(low)),
        shade: rim.sub(dark).add(1),
    };
}
