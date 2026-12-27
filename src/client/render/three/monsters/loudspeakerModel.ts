import * as THREE from 'three/webgpu';
import type { PlainActorModel } from '../../renderer.ts';
import type { CreateShape } from '../actorModels.ts';
import { createLoft, createUpright, mute } from '../loftShapes.ts';
import type { BoneSpot } from './dockRig.ts';
import { addSkins, createBones, createPaintedMaterial, finishShape, joinParts } from './dockRig.ts';
import { plain } from './figureShapes.ts';

type Bone = 'post' | 'box' | 'cone';
const BONES: Record<Bone, BoneSpot<Bone>> = {
    post: { at: [0, 0, 0] },
    box: { at: [0, 1.45, 0], parent: 'post' },
    cone: { at: [0.3, 0, 0], parent: 'box' },
};
const HEIGHT = 2.2;
const paint = new THREE.Color();
const SHELL = mute(0x6a4a5c, 1, 1);
const DARK = new THREE.Color(0x1c1420);
const NEON = new THREE.Color(0xff3d9a);

/** Seconds from one beat to the next, as in `beat.ts`. */
const BEAT = 0.5;

let shape: THREE.BufferGeometry | undefined;
function createSpeaker(): THREE.BufferGeometry {
    const square = [Math.PI / 4, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    const post = createUpright(
        [
            [0, 0, 0.42, 0.42, 0.42],
            [0.08, 0, 0.36, 0.36, 0.36],
            [0.12, 0, 0.08, 0.08, 0.08],
            [1, 0, 0.07, 0.07, 0.07],
        ],
        8,
    );
    const box = createLoft(
        [
            { at: [0, -0.7, 0], size: [0.42, 0.56] },
            { at: [0, 0.7, 0], size: [0.36, 0.5] },
        ],
        { up: [1, 0, 0], angles: square, start: 0, end: 0.03 },
    );
    const disc = (y: number, radius: number, deep: number) =>
        createLoft(
            [
                { at: [0, y, 0], size: [radius, radius] },
                { at: [0.05, y, 0], size: [radius * 0.92, radius * 0.92] },
            ],
            { up: [0, 1, 0], sides: 10, end: deep },
        );
    return joinParts<Bone>(
        [
            { bone: 'post', shape: finishShape(post, plain(DARK)) },
            { bone: 'box', shape: finishShape(box, plain(SHELL)) },
            { bone: 'cone', shape: finishShape(disc(-0.2, 0.3, -0.12), () => DARK) },
            { bone: 'cone', shape: finishShape(disc(0.36, 0.17, -0.06), () => DARK) },
            ...([-0.2, 0.36] as const).map((y) => {
                const radius = y < 0 ? 0.31 : 0.18;
                const rim = Array.from({ length: 13 }, (_, index) => {
                    const turn = (index / 12) * Math.PI * 2;
                    return {
                        at: [0.05, y + Math.cos(turn) * radius, Math.sin(turn) * radius] as const,
                        size: [0.022, 0.022] as const,
                    };
                });
                return {
                    bone: 'cone' as const,
                    shape: finishShape(
                        createLoft(rim, { up: [1, 0, 0], sides: 4 }),
                        () => paint.copy(NEON),
                        2.2,
                    ),
                };
            }),
        ],
        BONES,
    );
}

/** One of the loudspeakers that the diva sings through. Its cones jump with every beat. */
export const createLoudspeaker: CreateShape<PlainActorModel> = (model, _radius, createMaterial) => {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    figure.scale.setScalar(model.height / HEIGHT);
    body.add(figure);
    const material = createPaintedMaterial(createMaterial);
    const bones = createBones(figure, BONES);
    shape ??= createSpeaker();
    addSkins(figure, bones, material, [{ shape, castsShadow: true }]);
    return {
        body,
        materials: [material],
        sway(clock, _step, flash) {
            const beat = (1 - (clock % BEAT) / BEAT) ** 2;
            bones.cone.scale.set(1 + beat * 0.9, 1 + beat * 0.05, 1 + beat * 0.05);
            bones.box.rotation.set(0, 0, flash * 0.12 - beat * 0.02);
        },
    };
};
