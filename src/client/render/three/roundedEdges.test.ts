import type * as THREE from 'three/webgpu';
import { vec3 } from 'three/tsl';
import { describe, expect, it } from 'vitest';
import { roundEdges, showEdge } from './roundedEdges.ts';

/** What nodes are made of, as far as the ones here use it. */
interface Inside {
    type: string;
    op?: string;
    method?: string;
    value?: number | { x: number; y: number; z?: number };
    components?: string;
    node?: Inside;
    nodes?: Inside[];
    aNode?: Inside;
    bNode?: Inside | null;
}

const OPERATORS: Record<string, (a: number, b: number) => number> = {
    '+': (a, b) => a + b,
    '-': (a, b) => a - b,
    '*': (a, b) => a * b,
    '/': (a, b) => a / b,
    min: Math.min,
    max: Math.max,
    abs: Math.abs,
    sign: Math.sign,
};

/** Works out here what a graphics card would, for nodes made of fixed numbers. */
function workOut(node: Inside): number[] {
    const { type, op, method, value, components, nodes, aNode, bNode } = node;
    if (nodes) return nodes.flatMap(workOut);
    if (typeof value === 'number') return [value];
    if (value) return value.z === undefined ? [value.x, value.y] : [value.x, value.y, value.z];
    if (components && node.node) {
        const whole = workOut(node.node);
        return [...components].map((one) => whole['xyz'.indexOf(one)] ?? NaN);
    }
    const work = OPERATORS[op ?? method ?? ''];
    if (!work || !aNode) throw new Error(`Can't work out ${type} ${op ?? method ?? ''}`);
    const [a, b] = [workOut(aNode), bNode ? workOut(bNode) : [0]];
    const count = Math.max(a.length, b.length);
    const pick = (from: number[], i: number) => (from.length === 1 ? from[0] : from[i]) ?? NaN;
    return Array.from({ length: count }, (_, i) => work(pick(a, i), pick(b, i)));
}
const read = (node: THREE.Node) => workOut(node);

/** Far from every edge, in metres. */
const FAR = 1;
const same = (size: number) => vec3(size, size, size);

/** From a camera close by to one far away: how much of a board a pixel covers, in metres. */
const PIXELS = [0.003, 0.012, 0.02, 0.035];

describe('edges of flat boards', () => {
    // Read only at the middle of each pixel, a line thinner than one comes and goes along a slanted edge.
    it.each(PIXELS)('show as much wherever pixels of %s m lie', (pixel) => {
        const wide = Math.min(0.02, pixel * 2);
        for (let shift = 0; shift < 1; shift += 0.1) {
            let shown = 0;
            for (let i = 0; i < 40; i++) {
                const away = (i + shift - 0.5) * pixel;
                // The first pixel is partly beyond the edge, and shows as much less of the board.
                const covered = Math.min(1, away / pixel + 0.5);
                const [share = NaN] = read(showEdge(vec3(away, FAR, FAR), wide, same(pixel)));
                shown += share * covered * pixel;
            }
            expect(shown).toBeCloseTo(wide, 6);
        }
    });

    // Smooth steel would mirror the moon in the one sliver of its edge that has the right angle, as a broken white line.
    it.each(PIXELS)('mirror nothing where they lean, with pixels of %s m', (pixel) => {
        let leaning = 0;
        for (let away = -pixel / 2; away < 0.05; away += 0.0005)
            for (const edges of [
                vec3(away, FAR, FAR),
                vec3(FAR, away, FAR),
                vec3(FAR, FAR, away),
            ]) {
                const { slope, matte } = roundEdges(edges, same(pixel));
                const [lean, [dull = NaN]] = [Math.hypot(...read(slope)), read(matte)];
                if (lean > 0) leaning++;
                // Up to about 10 degrees, it may still be on its way there.
                expect(dull).toBeGreaterThanOrEqual(Math.min(1, lean / 0.17));
            }
        expect(leaning).toBeGreaterThan(30);
        expect(read(roundEdges(same(FAR), same(pixel)).matte)).toEqual([0]);
    });
});
