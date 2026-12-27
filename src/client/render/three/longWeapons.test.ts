import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { createActorModel } from './actorModels.ts';
import { freeMoves } from './moves/freeMoves.ts';
import { dressActor } from './wornModels.ts';

// Long weapons that are only carried, next to the widest skirt there is.

type FreeMove = keyof typeof freeMoves;
const NAMES = Object.keys(freeMoves) as FreeMove[];
const LASTS = { windup: 0.12, recovery: 0.32 };
const STEP = 1 / 120;
/** These throw the weapon, or turn all of it with the body. */
const SWUNG: readonly FreeMove[] = ['toss', 'kick', 'glide'];
/** These fling the skirt about more than anything carried could make up for. */
const FLUNG: readonly FreeMove[] = ['leap'];
const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });

/** Does a move, and lists the moments at which the weapon goes through the silk, and through the head. */
function listCrossings(weapon: 'spear' | 'staff', name: FreeMove) {
    const source = { name: 'dancer', color: 0xffffff, height: 2 } as const;
    const model = { ...createActorModel(source, 0.5, vec3(0)), worn: [], lit: [] };
    dressActor(model, [{ name: weapon, color: 0x808080, slot: 'mainHand' }], createMaterial);
    const { body, anchors, materials, sway } = model;
    const [hand, head] = [anchors?.mainHand, anchors?.head?.parent];
    if (!hand || !head) throw new Error('No hand or no head');
    const petals: THREE.Object3D[] = [];
    body.traverse((one) => {
        if (one instanceof THREE.Mesh && one.material === materials[1]) petals.push(one);
    });
    const held = hand.children[0];
    if (!held) throw new Error('Nothing in the hand');
    // Without where the hand is.
    const { min, max } = new THREE.Box3().setFromObject(held.clone());
    const [grip, low, top] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const [middle, near] = [new THREE.Vector3(), new THREE.Vector3()];
    const caster = new THREE.Raycaster();
    const [silk, inHead]: [number[], number[]] = [[], []];
    let clock = 0;
    const step = (progress?: number) =>
        sway?.(
            (clock += STEP),
            STEP,
            0,
            progress === undefined ? undefined : { name, progress, lasts: LASTS },
            1,
            { worn: 1, isChanged: false },
        );
    for (let frame = 0; frame < 90; frame++) step();
    for (let time = 0; time < LASTS.windup + LASTS.recovery; time += STEP) {
        const since = time - LASTS.windup;
        const progress = since / (since < 0 ? LASTS.windup : LASTS.recovery);
        step(progress);
        body.updateMatrixWorld(true);
        if (!hand.visible) continue;
        grip.setFromMatrixPosition(hand.matrixWorld);
        hand.localToWorld(low.set(min.x, 0, 0));
        hand.localToWorld(top.set(max.x, 0, 0));
        caster.set(grip, near.subVectors(low, grip).normalize());
        caster.far = grip.distanceTo(low);
        if (caster.intersectObjects(petals).length > 0) silk.push(progress);
        head.localToWorld(middle.set(0, 0, 0));
        new THREE.Line3(low, top).closestPointToPoint(middle, true, near);
        if (near.distanceTo(middle) < 0.15) inHead.push(progress);
    }
    return { silk, inHead };
}

describe.each(['spear', 'staff'] as const)('a carried %s', (weapon) => {
    it.each(NAMES.filter((name) => !SWUNG.includes(name)))(
        'stays out of the skirt and the head in %s',
        (name) => {
            const { silk, inHead } = listCrossings(weapon, name);
            expect(inHead).toEqual([]);
            if (FLUNG.includes(name)) return;
            // The silk is loose, and may touch it for a frame or two as it swings by.
            expect(silk.length, silk.join()).toBeLessThanOrEqual(2);
        },
    );
});
