import * as THREE from 'three/webgpu';
import { createFeather, lookLike } from './birdFeathers.ts';
import type { Plumage } from './birdPlumage.ts';
import { createLoft, createUpright, mergeShapes } from './loftShapes.ts';
import type { Anatomy } from './personShapes.ts';
import { JOINTS } from './personShapes.ts';

// The arms of a bird person: slender, feathered down to the wrist, with three fingers and a thumb.

/** An upper and a lower arm, painted by whoever is dressed in them. */
export function createArms(): Pick<Anatomy['limbs'], 'upperArm' | 'lowerArm'> {
    const half = JOINTS.arm / 2;
    const upperArm = createUpright(
        [
            [-half + 0.005, 0, 0.032, 0.032, 0.03],
            [-half + 0.045, 0, 0.041, 0.041, 0.04],
            [0.04, 0, 0.03, 0.03, 0.029],
            [half, 0, 0.024, 0.024, 0.024],
        ],
        7,
        { start: 0.02, end: 0.02 },
    );
    const finger = (z: number, x: number, long: number) =>
        createLoft(
            [
                { at: [x, half + 0.035, z], size: [0.009, 0.009] },
                { at: [x + 0.008, half + 0.035 + long * 0.6, z * 1.3], size: [0.008, 0.008] },
                { at: [x + 0.002, half + 0.035 + long, z * 1.35], size: [0.005, 0.005] },
            ],
            { up: [1, 0, 0], sides: 5, start: 0, end: 0.02 },
        );
    const lowerArm = mergeShapes([
        createUpright(
            [
                [-half, 0, 0.026, 0.026, 0.026],
                [-0.07, 0, 0.029, 0.03, 0.028],
                [0.04, 0, 0.022, 0.022, 0.021],
                [half - 0.02, 0, 0.017, 0.017, 0.016],
                [half + 0.01, 0, 0.024, 0.022, 0.017],
                [half + 0.045, 0, 0.022, 0.019, 0.014],
            ],
            7,
            { start: 0.02, end: 0.01 },
        ),
        finger(-0.011, 0.012, 0.06),
        finger(0, 0.014, 0.066),
        finger(0.011, 0.012, 0.06),
        finger(0.004, 0.034, 0.035),
    ]);
    return { upperArm, lowerArm };
}

/** Short feathers that point down an arm, from the shoulder or the elbow, which are at -y. */
export function createSleeve(plumage: Plumage, isLower: boolean): THREE.BufferGeometry[] {
    const { main, dark } = plumage;
    const rows = isLower ? [-0.12, -0.05, 0.02] : [-0.12, -0.03, 0.06];
    return rows.flatMap((y, row) =>
        Array.from({ length: 6 }, (_, index) => {
            const around = ((index + (row % 2) * 0.5) / 6) * Math.PI * 2;
            const [x, z] = [Math.cos(around), Math.sin(around)];
            const reach = isLower ? 0.027 - row * 0.002 : 0.037 - row * 0.004;
            // Those behind the arm are longer, as in the edge of a wing.
            const long = 0.1 + 0.05 * Math.max(0, -x);
            const root = new THREE.Vector3(x * reach, y, z * reach);
            const tip = new THREE.Vector3(
                x * (reach + 0.022 + 0.03 * Math.max(0, -x)),
                y + long,
                z * (reach + 0.016),
            );
            return createFeather({
                spine: [root, root.clone().lerp(tip, 0.35), tip],
                widths: [0.01, 0.028, 0],
                out: new THREE.Vector3(x, 0, z),
                look: lookLike(
                    isLower && row === rows.length - 1 ? dark : main,
                    row * 6 + index + (isLower ? 100 : 0),
                ),
            });
        }),
    );
}
