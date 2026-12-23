import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { townsperson } from '../models/townspersonModel.ts';
import type { BuildContext } from '../modelParts.ts';
import type { TownspersonName, WornView } from '../../renderer.ts';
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

const dyes = { color: 0x123456, trim: 0x654321 };
const CLOTHES: readonly WornView[] = [
    { name: 'pointedHat', ...dyes, slot: 'head' },
    { name: 'crown', ...dyes, slot: 'head' },
    { name: 'longCoat', ...dyes, slot: 'torso' },
    { name: 'gown', ...dyes, slot: 'torso' },
    { name: 'ropeBelt', ...dyes, slot: 'waist' },
    { name: 'gauntlets', ...dyes, slot: 'hands' },
    { name: 'patchworkSkirt', ...dyes, slot: 'legs' },
    { name: 'waders', ...dyes, slot: 'legs' },
    { name: 'sneakers', ...dyes, slot: 'feet' },
];

it.each(Object.keys(townspeople) as TownspersonName[])(
    'dresses the %s in anything, and gives them their own clothes back',
    (who) => {
        const { moving } = townsperson(
            { name: 'townsperson', who, color: 0xffffff },
            () => 0.5,
            context,
        );
        if (!moving?.dress) throw new Error('They should take clothes');
        const measure = () => {
            let look = 0;
            moving.object.traverse((part) => {
                if (!(part instanceof THREE.Mesh)) return;
                // Some of what is sold is cut like their own clothes, but dyed otherwise.
                const { attributes } = part.geometry as THREE.BufferGeometry;
                for (const value of attributes['color']?.array ?? []) look += 1 + value;
            });
            return look;
        };
        moving.update(1, { x: 1, y: 2 });
        const before = measure();
        const looks = new Set<number>();
        for (const one of CLOTHES) {
            moving.dress([one]);
            looks.add(measure());
            moving.update(1.1, { x: 1, y: 2 });
        }
        // Every one shows, and none stays on under the next.
        expect(looks.size).toBe(CLOTHES.length);
        expect(looks).not.toContain(before);
        moving.dress([]);
        expect(measure()).toBe(before);
    },
);
