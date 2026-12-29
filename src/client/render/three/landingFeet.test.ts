import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { Foot } from './kickingFeet.ts';
import { findLandings } from './landingFeet.ts';

const place = (x: number, slot?: string): Foot => {
    const joint = new THREE.Object3D();
    joint.position.set(x, 1, 0);
    return { joint, down: 1, ...(slot && { slot }) };
};
const round = (spots: readonly THREE.Vector3[]) =>
    spots.map(({ x, y, z }) => [x, y, z].map((one) => Math.round(one * 100) / 100));

it('finds where a foot has come down, once', () => {
    const feet = [place(1), place(2)];
    const before: boolean[] = [];
    const step = (...down: boolean[]) => round(findLandings(feet, down, undefined, before));
    // Those that stand there from the start haven't just come down.
    expect(step(true, true)).toEqual([]);
    expect(step(false, true)).toEqual([]);
    expect(step(true, false)).toEqual([[1, 0, 0]]);
    expect(step(true, false)).toEqual([]);
    expect(step(true, true)).toEqual([[2, 0, 0]]);
});

it('goes only by the feet that wear it, where a body tells them apart', () => {
    const feet = [place(1, 'frontHooves'), place(-1, 'hindHooves')];
    const land = (slot: string) => {
        const before: boolean[] = [];
        findLandings(feet, [false, false], slot, before);
        return round(findLandings(feet, [true, true], slot, before));
    };
    expect(land('frontHooves')).toEqual([[1, 0, 0]]);
    expect(land('hindHooves')).toEqual([[-1, 0, 0]]);
    // Boots are on both feet of someone with one slot for them.
    const boots: boolean[] = [];
    findLandings([place(1), place(2)], [false, false], 'boots', boots);
    expect(findLandings([place(1), place(2)], [true, true], 'boots', boots)).toHaveLength(2);
});
