import * as THREE from 'three/webgpu';
import { expect, it } from 'vitest';
import { allowCoats, coatBody, createCoatAmounts } from './bodyCoats.ts';

const theme = { hot: 0xffffff, main: 0x80c0ff, deep: 0x102040 };
const shape = { foot: 0, height: 2 };
const readCoats = (material: THREE.Material) =>
    (material.userData['coated'] as { coats: THREE.Vector4 }).coats.toArray();

function setup() {
    const material = new THREE.MeshStandardNodeMaterial();
    allowCoats(material);
    const amounts = createCoatAmounts();
    return {
        material,
        coat: (strength: number | undefined, seconds: number) => {
            const wanted = strength === undefined ? {} : { frost: { strength, theme } };
            coatBody([material, new THREE.MeshBasicMaterial()], amounts, wanted, shape, seconds);
            return readCoats(material);
        },
    };
}

it('leaves nothing on a body that no status ever touched, such as a frog', () => {
    expect(readCoats(setup().material)).toEqual([0, 0, 0, 0]);
});

it('covers a body softly, and lets it go more slowly', () => {
    const { coat } = setup();
    const [, begun = 0] = coat(1, 0.05);
    expect(begun).toBeGreaterThan(0.1);
    expect(begun).toBeLessThan(0.6);
    expect(coat(1, 2)).toEqual([0, 1, 0, 0]);
    const [, going = 0] = coat(undefined, 0.05);
    expect(1 - going).toBeLessThan(begun);
    expect(coat(undefined, 5)).toEqual([0, 0, 0, 0]);
});

it('is the same for one body at any frame rate', () => {
    const [slow, fast] = [setup(), setup()];
    const once = slow.coat(1, 0.1);
    for (let i = 0; i < 9; i++) fast.coat(1, 0.01);
    expect(fast.coat(1, 0.01)[1]).toBeCloseTo(once[1]);
});
