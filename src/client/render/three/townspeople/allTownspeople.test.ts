import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { townsperson } from '../models/townspersonModel.ts';
import type { BuildContext } from '../modelParts.ts';
import type { TownspersonName } from '../../renderer.ts';
import { townspeople } from './allTownspeople.ts';

const context: BuildContext = {
    files: new Map(),
    createMaterial: () => new THREE.MeshStandardNodeMaterial(),
};

it.each(Object.keys(townspeople) as TownspersonName[])(
    'keeps the %s in one piece, busy and with company',
    (who) => {
        const model = { name: 'townsperson', who, color: 0xffffff } as const;
        const { moving } = townsperson(model, () => 0.5, context);
        if (!moving) throw new Error('They should move');
        let clock = 100;
        let last: THREE.Vector3[] | undefined;
        for (const focus of [
            { x: 0, y: 20 },
            { x: 1, y: 2 },
        ]) {
            for (const end = clock + 30; clock < end; clock += 1 / 30) {
                moving.update(clock, focus);
                moving.object.updateMatrixWorld(true);
                const places: THREE.Vector3[] = [];
                moving.object.traverse((part) =>
                    places.push(new THREE.Vector3().setFromMatrixPosition(part.matrixWorld)),
                );
                // Nothing leaves them, and nothing jumps from one frame to the next.
                for (const place of places) expect(place.length()).toBeLessThan(3);
                const jumps = places.map((place, index) =>
                    place.distanceTo(last?.[index] ?? place),
                );
                expect(Math.max(...jumps)).toBeLessThan(0.2);
                last = places;
            }
        }
    },
);
