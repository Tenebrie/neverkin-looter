import { vec3 } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import type { PlainActorModel } from '../../../sim/models.ts';
import { createActorModel } from './actorModels.ts';
import { weaponModels } from './weaponShapes.ts';
import { dressActor } from './wornModels.ts';

// The cards that float over a Hexdealer's left hand, whatever they carry in the right one.

const STEP = 1 / 120;
const WEAPONS = Object.keys(weaponModels) as (keyof typeof weaponModels)[];
const BODIES = [
    ...(['witch', 'witchMan', 'witchEnby'] as const),
    ...(['witchDeer', 'witchDeerMan', 'witchDeerEnby'] as const),
];
const createMaterial = (color: number) => new THREE.MeshStandardNodeMaterial({ color });

/** Everything that the materials of the cards are on. */
function findCards({ body, materials }: { body: THREE.Object3D; materials: readonly unknown[] }) {
    const ofCards = new Set(materials.slice(1));
    const cards: THREE.Object3D[] = [];
    body.traverse((one) => {
        if (one instanceof THREE.Mesh && ofCards.has(one.material))
            cards.push(one as THREE.Object3D);
    });
    return cards;
}

/** How far the cards are from the left hand at most, while they stand and run. */
function measureAway(name: (typeof BODIES)[number], weapon: keyof typeof weaponModels) {
    const source = { name, color: 0xffffff, height: 2 } as const;
    const model = { ...createActorModel(source, 0.5, vec3(0)), worn: [], lit: [] };
    const { body, anchors, sway } = model;
    dressActor(model, [{ name: weapon, color: 0x808080, slot: 'mainHand' }], createMaterial);
    const cards = findCards(model);
    const hand = anchors?.offHand;
    if (!hand || cards.length === 0) throw new Error('No hand or no cards');
    const [palm, middle, card] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let furthest = 0;
    for (let frame = 0; frame < 240; frame++) {
        if (frame >= 120) body.position.x += 7 * STEP;
        sway?.(frame * STEP, STEP, 0, undefined, 1, { worn: 1, isChanged: false });
        if (frame < 60 || frame % 5 > 0) continue;
        body.updateMatrixWorld(true);
        middle.set(0, 0, 0);
        for (const one of cards) middle.add(one.getWorldPosition(card));
        middle.divideScalar(cards.length);
        furthest = Math.max(furthest, middle.distanceTo(hand.getWorldPosition(palm)));
    }
    return furthest;
}

describe.each(BODIES)('the cards of a %s', (body) => {
    it.each(WEAPONS)('stay over the hand of whoever carries a %s', (weapon) => {
        expect(measureAway(body, weapon)).toBeLessThan(0.3);
    });
});

/** Whether any card can be seen a while after they took these weapons in hand. */
function showsCards(name: PlainActorModel['name'], slots: readonly ('mainHand' | 'offHand')[]) {
    const source = { name, color: 0xffffff, height: 2 } as const;
    const model = { ...createActorModel(source, 0.5, vec3(0)), worn: [], lit: [] };
    const cards = findCards(model);
    const swords = slots.map((slot) => ({ name: 'sword', color: 0x808080, slot }) as const);
    dressActor(model, swords, createMaterial);
    for (let frame = 0; frame < 120; frame++)
        model.sway?.(frame * STEP, STEP, 0, undefined, 1, { worn: 1, isChanged: false });
    return cards.some((card) => {
        let isShown = true;
        card.traverseAncestors((one) => (isShown &&= one.visible));
        return isShown;
    });
}

it.each(BODIES)('of a %s are gone while they hold a weapon in either hand', (body) => {
    expect(showsCards(body, ['mainHand'])).toBe(true);
    expect(showsCards(body, ['mainHand', 'offHand'])).toBe(false);
});

it.each(['humanWarden', 'humanWardenMan', 'humanWardenEnby'] as const)(
    'are nothing that a %s has',
    (body) => expect(showsCards(body, ['mainHand'])).toBe(false),
);
