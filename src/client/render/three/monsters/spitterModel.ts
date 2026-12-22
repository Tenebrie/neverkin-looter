import * as THREE from 'three/webgpu';
import type { CreateShape } from '../actorModels.ts';
import { ball, getEffort, join, part } from './monsterShapes.ts';

/** A bloated thing that is mostly a mouth. It swells before it spits. */
export const createSpitter: CreateShape = (model, radius, createMaterial) => {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    body.add(figure);
    const skin = createMaterial(model.color);
    const dark = createMaterial(0x3c5a1e);
    const pale = createMaterial(0xf2ffd0);
    const h = model.height;
    figure.add(
        join(
            skin,
            part(ball(radius * 1.1), [-0.05, h * 0.36, 0]),
            part(new THREE.CylinderGeometry(0.3, 0.2, 0.5, 14), [0.36, h * 0.62, 0], [0, 0, -0.9]),
        ),
        join(
            dark,
            part(
                new THREE.TorusGeometry(0.28, 0.07, 8, 16),
                [0.56, h * 0.73, 0],
                [Math.PI / 2 - 0.3, Math.PI / 2, 0],
            ),
            part(ball(0.2, 10), [-0.5, h * 0.5, 0]),
            part(ball(0.14, 10), [-0.34, h * 0.68, 0.22]),
            part(ball(0.14, 10), [-0.3, h * 0.66, -0.26]),
            ...[-1, 1].map((side) => part(ball(0.2, 10), [0.15, 0.12, side * 0.42])),
        ),
        join(pale, ...[-1, 1].map((side) => part(ball(0.11, 10), [0.2, h * 0.83, side * 0.27]))),
    );
    const phase = Math.random() * 6;
    return {
        body,
        materials: [skin, dark, pale],
        sway(clock, _step, _flash, pose) {
            const swell = getEffort(pose) * 0.28 + Math.sin(clock * 3 + phase) * 0.03;
            figure.scale.set(1 + swell, 1 - swell * 0.35, 1 + swell);
        },
    };
};
