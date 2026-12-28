import * as THREE from 'three/webgpu';
import type { CreateMaterial } from './builtWorn.ts';
import { buildPainted } from './builtWorn.ts';
import { ramp } from './loftShapes.ts';
import type { Doing } from './personModel.ts';
import { createScreenCard } from './weapons/deckShapes.ts';

/** The glow of a dead screen that still has something to say, one for each card. */
const SCREENS = [0x7fd8e8, 0xe8c070, 0xc890f0] as const;

/** The moves that deal a card, and how far into them a new one grows back in its place. */
const DEALS = {
    moves: ['deal', 'flourish'] as readonly (string | undefined)[],
    from: 0.45,
    to: 0.95,
};

export interface FloatingCards {
    /** Belongs in the space that hands are in. */
    object: THREE.Object3D;
    materials: readonly THREE.MeshStandardNodeMaterial[];
    /** Where the open hand is while it has nothing to do, for its owner to keep up to date. */
    palm: THREE.Vector3;
    update: (doing: Pick<Doing, 'clock' | 'step' | 'pose' | 'left' | 'hands'>) => void;
}

/** The three cards that float over a Hexdealer's left hand, unless they hold a weapon in it. */
export function createFloatingCards(createMaterial: CreateMaterial): FloatingCards {
    const object = new THREE.Group();
    const built = SCREENS.map((hex) => {
        const { body, shine } = createScreenCard(hex);
        const card = buildPainted(createMaterial, [body], [shine]);
        card.object.traverse((part) => (part.userData['castsShadow'] = false));
        object.add(card.object);
        return card;
    });
    const palm = new THREE.Vector3();
    /** Where the cards float, which follows the palm a moment later. */
    const under = new THREE.Vector3();
    let isFloating = false;
    let dealt = -1;
    let lastBegun = 0;
    /** How far a card that was dealt has grown back. */
    let back = 1;
    /** How much of them is there, from 0 to 1. */
    let shown: number | undefined;

    return {
        object,
        materials: built.flatMap(({ materials }) => materials),
        palm,
        update({ clock, step, pose, left, hands }) {
            const { playing, progress, begun } = hands.mover;
            const isDealing = DEALS.moves.includes(playing?.asked);
            if (isDealing && begun !== lastBegun) dealt = (dealt + 1) % built.length;
            lastBegun = begun;
            // It leaves with the hand that deals it.
            if (!isDealing) back = Math.min(1, back + step * 4);
            else if (progress < 0) back = 1;
            else back = Math.max(0.001, ramp(progress, DEALS.from, DEALS.to));

            const wantedShare = hands.held.off ? 0 : 1;
            shown ??= wantedShare;
            shown += (wantedShare - shown) * (1 - Math.exp(-step * 14));
            // Where that hand helps with a weapon, or is thrown about, they float there by themselves.
            const isBusy = hands.stance.both > 0.5;
            const isWithHand = !isBusy && (!playing || isDealing);
            const wanted = isWithHand ? left : palm;
            if (isFloating) under.lerp(wanted, 1 - Math.exp(-step * 16));
            else under.copy(wanted);
            isFloating = true;
            const hover = Math.sin(clock * 1.7) * 0.012;
            object.position.set(under.x + 0.05, under.y + 0.2 + hover, under.z);
            const isRolling = pose?.name === 'roll' && pose.progress > 0;
            object.scale.setScalar(isRolling ? 0.001 : Math.max(0.001, shown));
            object.visible = shown > 0.01;
            for (const [index, card] of built.entries()) {
                const spot = index - 1;
                card.object.position.set(-0.012 * spot, -0.02 * Math.abs(spot), spot * 0.095);
                card.object.position.y += Math.sin(clock * 1.7 + index * 1.1) * 0.012;
                card.object.rotation.set(
                    spot * 0.32,
                    -spot * 0.25 + Math.sin(clock * 0.9 + index) * 0.12,
                    0.3,
                );
                card.object.scale.setScalar(index === dealt ? back : 1);
            }
        },
    };
}
