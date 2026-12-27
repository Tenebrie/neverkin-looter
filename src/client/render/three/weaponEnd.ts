import * as THREE from 'three/webgpu';
import type { BuiltActor } from './actorModels.ts';
import type { WeaponEnd } from './stage.ts';

/** How far a fist reaches beyond where a weapon would be held, in metres. */
const FIST = 0.1;

const toHand = new THREE.Matrix4();
const inHand = new THREE.Matrix4();
const box = new THREE.Box3();
const grip = new THREE.Vector3();

/** How far what is in a hand reaches ahead of it, along the weapon, in the hand's own size. */
function measureAhead(hand: THREE.Object3D): number {
    let most = FIST;
    toHand.copy(hand.matrixWorld).invert();
    hand.traverseVisible((part) => {
        if (!(part instanceof THREE.Mesh)) return;
        const geometry = part.geometry as THREE.BufferGeometry;
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        if (!geometry.boundingBox) return;
        box.copy(geometry.boundingBox).applyMatrix4(
            inHand.multiplyMatrices(toHand, part.matrixWorld),
        );
        most = Math.max(most, box.max.x);
    });
    return most;
}

/** Where the weapon in that hand ends, or the one held furthest ahead, as they were last drawn, see `WeaponEnd`. */
export function getWeaponEnd(
    { mainHand, offHand }: NonNullable<BuiltActor['anchors']> = {},
    facing: number,
    wanted?: WeaponEnd['hand'],
): WeaponEnd | undefined {
    const ahead = new THREE.Vector3(Math.cos(facing), 0, Math.sin(facing));
    const hands = { mainHand, offHand };
    const ends = (['mainHand', 'offHand'] as const).flatMap((name): WeaponEnd[] => {
        const hand = hands[name];
        if (!hand || (wanted && name !== wanted)) return [];
        hand.updateWorldMatrix(true, true);
        const tip = new THREE.Vector3(measureAhead(hand), 0, 0).applyMatrix4(hand.matrixWorld);
        const along = new THREE.Vector3(1, 0, 0).transformDirection(hand.matrixWorld);
        const length = tip.distanceTo(grip.setFromMatrixPosition(hand.matrixWorld));
        return [{ hand: name, tip, along, length }];
    });
    return ends.toSorted((a, b) => b.tip.dot(ahead) - a.tip.dot(ahead))[0];
}
