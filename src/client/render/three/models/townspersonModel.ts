import * as THREE from 'three/webgpu';
import type { TownspersonModel } from '../../renderer.ts';
import type { BuildModel } from '../modelParts.ts';
import type { Gesture } from '../personModel.ts';
import { createPerson } from '../personModel.ts';
import type { Dressed } from '../wornModels.ts';
import { dressActor } from '../wornModels.ts';
import { townspeople } from '../townspeople/allTownspeople.ts';

/** How close someone has to be for them to look up, and how far they turn their head, in radians. */
const ATTENTION = { distance: 7, turn: 1.15 };
/** Beyond this they are out of sight, and needn't move. */
const OUT_OF_SIGHT = 32;
/** The longest step they take at once, if time jumps. */
const MAX_STEP = 0.1;

/** Someone at their place, who goes on with their work, and looks up when our character is close. */
export const townsperson: BuildModel<TownspersonModel> = ({ who }, random, { createMaterial }) => {
    const { look, held = {}, idle, raised = 0 } = townspeople[who];
    const painted = createMaterial(0xffffff);
    painted.vertexColors = true;
    /** So that no two of them breathe and move together. */
    const ahead = random() * 60;
    const focusHere = new THREE.Vector3();
    let attention = 0;
    let looking = 0;

    const hands = { left: new THREE.Group(), right: new THREE.Group() };
    for (const side of ['left', 'right'] as const) {
        const shape = held[side];
        if (shape) hands[side].add(new THREE.Mesh(shape.clone(), painted));
    }
    const gesture = (now: Gesture) => {
        const distance = Math.hypot(focusHere.x, focusHere.z);
        const angle = Math.atan2(-focusHere.z, focusHere.x);
        // Not at who is behind their back.
        const isClose = distance < ATTENTION.distance && Math.abs(angle) < 2.2;
        const soften = 1 - Math.exp(-now.step * 5);
        attention += (Number(isClose) - attention) * soften;
        const { turn } = ATTENTION;
        const wanted = isClose ? Math.max(-turn, Math.min(turn, angle)) : 0;
        looking += (wanted - looking) * soften;
        idle({ now, attention, hands });
        now.look += looking;
        now.turn += looking * 0.3;
        now.bow *= 1 - attention;
        for (const side of ['left', 'right'] as const) hands[side].position.copy(now[side]);
    };

    const person = createPerson(look, painted, { gesture });
    const { body, chest, sway, wear, anchors } = person;
    const dressed: Dressed = {
        ...{ body, wear, anchors: { head: anchors.head }, materials: [painted] },
        ...{ worn: [], lit: [] },
    };
    chest.add(hands.left, hands.right);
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
            update(clock, focus) {
                const step = Math.min(MAX_STEP, Math.max(0, clock - (last ?? clock - 0.016)));
                last = clock;
                object.updateWorldMatrix(true, false);
                object.worldToLocal(focusHere.set(focus.x, 0, focus.y));
                if (Math.hypot(focusHere.x, focusHere.z) > OUT_OF_SIGHT) return;
                sway(clock + ahead, step, 0, undefined);
            },
        },
    };
};
