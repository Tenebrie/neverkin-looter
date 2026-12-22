import * as THREE from 'three/webgpu';
import type { CreateShape } from '../actorModels.ts';
import { ball, join, part } from './monsterShapes.ts';

/** How far its arms are turned: hanging, raised above its head, and on the ground in front. */
const ARM = { rest: 0.3, raised: 2.75, down: 0.95 };

/** All shoulders, with fists to match. */
export const createBrute: CreateShape = (model, radius, createMaterial) => {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    body.add(figure);
    const skin = createMaterial(model.color);
    const dark = createMaterial(0x4a2a2a);
    const bone = createMaterial(0xe8d8b8);
    const h = model.height;
    const shoulder = h * 0.66;
    figure.add(
        join(
            skin,
            part(
                new THREE.CapsuleGeometry(radius * 0.72, radius * 0.75, 6, 16),
                [0, shoulder, 0],
                [Math.PI / 2, 0, 0],
            ),
            part(ball(radius * 0.6), [-0.08, h * 0.38, 0]),
            part(ball(0.3), [radius * 0.78, shoulder + 0.2, 0]),
        ),
        join(
            dark,
            ...[-1, 1].map((side) =>
                part(new THREE.CylinderGeometry(0.2, 0.26, h * 0.32, 10), [
                    -0.05,
                    h * 0.16,
                    side * radius * 0.42,
                ]),
            ),
            part(
                new THREE.TorusGeometry(radius * 0.58, 0.08, 6, 18),
                [-0.06, h * 0.34, 0],
                [Math.PI / 2, 0, 0],
            ),
        ),
        join(
            bone,
            ...[-1, 1].map((side) =>
                part(
                    new THREE.ConeGeometry(0.1, 0.5, 8),
                    [radius * 0.8, shoulder + 0.5, side * 0.3],
                    [side * 0.7, 0, -0.35],
                ),
            ),
        ),
    );
    const arms = [-1, 1].map((side) => {
        const arm = new THREE.Group();
        arm.position.set(0.1, shoulder + 0.05, side * radius * 1.05);
        arm.add(
            join(
                skin,
                part(new THREE.CylinderGeometry(0.17, 0.22, h * 0.42, 10), [0, -h * 0.21, 0]),
                part(ball(0.36), [0, -h * 0.48, 0]),
            ),
        );
        figure.add(arm);
        return { arm, side };
    });
    const phase = Math.random() * 6;
    return {
        body,
        materials: [skin, dark, bone],
        sway(clock, _step, _flash, pose) {
            let turn = ARM.rest + Math.sin(clock * 2.2 + phase) * 0.06;
            let lean = 0;
            if (pose && pose.progress < 0) {
                const up = Math.min(1, (1 + pose.progress) / 0.8);
                // The last moment is the blow itself.
                const fall = Math.max(0, (pose.progress + 0.1) / 0.1);
                const raised = ARM.rest + (ARM.raised - ARM.rest) * up * up * (3 - 2 * up);
                turn = raised + (ARM.down - raised) * fall;
                lean = 0.16 * up - 0.5 * fall;
            } else if (pose) {
                const back = Math.max(0, (pose.progress - 0.35) / 0.65);
                turn = ARM.down + (ARM.rest - ARM.down) * back;
                lean = -0.34 * (1 - back);
            }
            figure.rotation.z = lean;
            for (const { arm, side } of arms) arm.rotation.set(side * 0.12, 0, turn);
        },
    };
};
