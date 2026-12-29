import type * as THREE from 'three/webgpu';
import { fwidth, sign, vec2, vec3 } from 'three/tsl';

/** How wide the rounded edge of a board is, in metres of a kit. Wider than a real one, or nobody would see it. */
const ROUND = 0.024;
/** How far it leans out. 1 is 45 degrees. */
const LEAN = 0.8;
/** Feet and weather rub the corner pale where it begins, and it gets a little darker right at the gap. */
const RIM = 0.3;
const GAP = { dark: 0.25, wide: 0.006 };
/** Where the pale corner lies, and how far the lean reaches, as parts of `ROUND`. */
const [CORNER, LEANING] = [0.25, 0.8];
/** This much of an edge in a pixel is enough for it to be matte. */
const MATTE_FROM = 0.2;

/**
 * How much of what one sees of a pixel is closer than `wide` to an edge, where `away` is how far its middle is and `pixel` how
 * much of the board it covers, all in metres. Worked out rather than read at the middle, as an edge is often thinner than a
 * pixel: over all pixels across it, it adds up to the same wherever they happen to lie. Fades at least over half of `wide`.
 */
export function showEdge(
    away: THREE.Node<'vec3'>,
    wide: number,
    pixel: THREE.Node<'vec3'>,
): THREE.Node<'vec3'> {
    const half = pixel.max(wide / 2).div(2);
    // Nothing of the board lies beyond its edge, where the middle of a pixel can be.
    const from = away.sub(half).max(0);
    const to = away.add(half);
    return to.min(wide).sub(from).max(0).div(to.sub(from).max(1e-6)).min(1);
}

/** The largest of three. */
const most = (three: THREE.Node<'vec3'>) => three.x.max(three.y).max(three.z);

/**
 * What a flat board lacks to look like a thick one: edges that lean out into the gap beside it, rubbed pale, and dark along
 * that gap. `edges` is how far a point is, in metres, from its side with the smaller `v`, from that with the larger one, and
 * from its nearer end, which is negative for the one with the smaller `u`. `slope` goes with the relief of its surface.
 *
 * `matte` says where nothing may mirror. An edge bends through many angles, and only in one of them does smooth steel mirror
 * the moon: a white line that is thinner than a pixel, and so comes and goes along the edge.
 */
export function roundEdges(edges: THREE.Node<'vec3'>, pixel: THREE.Node<'vec3'> = fwidth(edges)) {
    const away = vec3(edges.x, edges.y, edges.z.abs());
    const leaning = showEdge(away, ROUND * LEANING, pixel);
    const rim = most(leaning.sub(showEdge(away, ROUND * CORNER, pixel))).mul(RIM);
    const dark = most(showEdge(away, GAP.wide / 2, pixel)).mul(GAP.dark);
    return {
        slope: vec2(leaning.z.mul(sign(edges.z)), leaning.y.sub(leaning.x)).mul(LEAN),
        shade: rim.sub(dark).add(1),
        matte: most(leaning).div(MATTE_FROM).min(1),
    };
}
