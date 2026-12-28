import * as THREE from 'three/webgpu';
import type { TownspersonModel } from '../../renderer.ts';
import type { Vec2 } from '../../../../sim/world.ts';
import type { BuildModel } from '../modelParts.ts';
import type { AtRest } from '../personModel.ts';
import { createPerson } from '../personModel.ts';
import type { Dressed } from '../wornModels.ts';
import { dressActor } from '../wornModels.ts';
import { townspeople } from '../townspeople/allTownspeople.ts';

/** How close someone has to be for them to look up, and how far they turn their head, in radians. */
const ATTENTION = { distance: 7, turn: 1.15 };
/** How far they bend towards something on the ground, in radians. */
const LOOK_DOWN = 0.22;
/** The longest step they take at once, if time jumps. */
const MAX_STEP = 0.1;

/**
 * Someone at their place, who goes on with their work, and looks up when our character is close, or something is
 * dropped near them, which goes first.
 */
export const townsperson: BuildModel<TownspersonModel> = ({ who }, random, { createMaterial }) => {
    const { look, held = {}, idle, raised = 0 } = townspeople[who];
    const painted = createMaterial(0xffffff);
    painted.vertexColors = true;
    /** So that no two of them breathe and move together. */
    const ahead = random() * 60;
    const spot = new THREE.Vector3();
    /** Where something is from them. */
    const see = ({ x, y }: Vec2) => {
        object.worldToLocal(spot.set(x, 0, y));
        const distance = Math.hypot(spot.x, spot.z);
        const angle = Math.atan2(-spot.z, spot.x);
        // Not at what is behind their back.
        return { distance, angle, isSeen: distance < ATTENTION.distance && Math.abs(angle) < 2.2 };
    };
    /** What they look at, if anything. */
    let target: { angle: number; isLow: boolean } | undefined;
    let attention = 0;
    let looking = 0;
    let down = 0;

    const hands = { left: new THREE.Group(), right: new THREE.Group() };
    for (const side of ['left', 'right'] as const) {
        const shape = held[side];
        if (shape) hands[side].add(new THREE.Mesh(shape.clone(), painted));
    }
    const work = (now: AtRest) => {
        const soften = 1 - Math.exp(-now.step * 5);
        attention += (Number(target !== undefined) - attention) * soften;
        const { turn } = ATTENTION;
        const wanted = target ? Math.max(-turn, Math.min(turn, target.angle)) : 0;
        looking += (wanted - looking) * soften;
        down += (Number(target?.isLow ?? false) - down) * soften;
        idle({ now, attention, hands });
        now.look += looking;
        now.turn += looking * 0.3;
        now.bow *= 1 - attention;
        now.bow += down * LOOK_DOWN;
        for (const side of ['left', 'right'] as const) hands[side].position.copy(now[side]);
    };

    const person = createPerson(look, painted, { idle: work });
    const { body, handSpace, sway, wear, anchors, headParts } = person;
    const dressed: Dressed = {
        ...{ body, wear, headParts, anchors: { head: anchors.head }, materials: [painted] },
        ...{ worn: [], lit: [] },
    };
    handSpace.add(hands.left, hands.right);
    body.traverse((one) => {
        if (one instanceof THREE.Mesh && one.userData['castsShadow'] !== false)
            one.castShadow = one.receiveShadow = true;
    });
    // People are made to look along x, and everything that is placed faces south.
    const object = new THREE.Group();
    object.rotation.y = -Math.PI / 2;
    object.position.y = raised;
    object.add(body);
    let last: number | undefined;
    return {
        moving: {
            object,
            dress: (worn) => dressActor(dressed, worn, createMaterial),
            update(clock, focus, dropped = []) {
                const step = Math.min(MAX_STEP, Math.max(0, clock - (last ?? clock - 0.016)));
                last = clock;
                object.updateWorldMatrix(true, false);
                const [closest] = dropped
                    .map(see)
                    // What flies to them is right there.
                    .filter(({ isSeen, distance }) => isSeen && distance > 0.5)
                    .sort((a, b) => a.distance - b.distance);
                const player = see(focus);
                const seen = closest ?? (player.isSeen ? player : undefined);
                target = seen && { angle: seen.angle, isLow: closest !== undefined };
                sway(clock + ahead, step, 0, undefined);
            },
        },
    };
};
