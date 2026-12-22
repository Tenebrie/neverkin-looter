import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import type { BuildContext } from '../modelParts.ts';
import { file } from './fileModel.ts';

/** What is built from a file with these marks. */
function build(marks: Record<string, [number, number, number]>) {
    const found = {
        shape: new THREE.BufferGeometry(),
        marks: new Map(
            Object.entries(marks).map(([name, at]) => [name, new THREE.Vector3(...at)] as const),
        ),
    };
    const context = { files: new Map([['rig', found]]) } as unknown as BuildContext;
    return file({ name: 'file', file: 'rig', color: 0x6fe08a }, () => 0, context);
}

it('lets light rise where the file marks a column', () => {
    const { moving, lightAt } = build({ column: [1, 0.5, 2], light: [0, 1.7, 0] });
    expect(moving?.object.position.toArray()).toEqual([1, 0.5, 2]);
    expect(lightAt?.toArray()).toEqual([0, 1.7, 0]);
});

it('stands a portal where the file marks one', () => {
    const { moving } = build({ portal: [0, 0.2, 1] });
    expect(moving?.object.position.toArray()).toEqual([0, 0.2, 1]);
});

it('moves nothing without a flame, a column or a portal, whatever else is marked', () => {
    expect(build({ person: [1, 0, 0] }).moving).toBeUndefined();
});
