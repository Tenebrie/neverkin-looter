import * as THREE from 'three/webgpu';
import type { CreateShape } from '../actorModels.ts';
import { ball, getEffort, join, part } from './monsterShapes.ts';

/** An empty robe with a halo it probably didn't earn. */
export const createMender: CreateShape = (model, radius, createMaterial) => {
    const body = new THREE.Group();
    const figure = new THREE.Group();
    body.add(figure);
    const robe = createMaterial(model.color);
    const dark = createMaterial(0x0c2a2a);
    const light = createMaterial(0xa8fff0);
    const h = model.height;
    figure.add(
        join(
            robe,
            part(new THREE.ConeGeometry(radius * 1.05, h * 0.72, 14), [0, h * 0.42, 0]),
            part(ball(radius * 0.62), [0, h * 0.78, 0]),
            part(new THREE.ConeGeometry(radius * 0.42, 0.5, 12), [-0.2, h * 0.94, 0], [0, 0, 0.7]),
        ),
        join(dark, part(ball(radius * 0.5, 12), [radius * 0.25, h * 0.77, 0])),
    );
    const halo = join(light, part(new THREE.TorusGeometry(0.36, 0.045, 6, 22), [0, 0, 0]));
    halo.position.set(-0.05, h * 1.1, 0);
    const hands = join(
        light,
        ...[-1, 1].map((side) => part(ball(0.12, 10), [radius * 0.95, h * 0.5, side * 0.42])),
    );
    figure.add(halo, hands);
    const phase = Math.random() * 6;
    return {
        body,
        materials: [robe, dark, light],
        sway(clock, _step, _flash, pose) {
            const effort = getEffort(pose);
            figure.position.y = 0.16 + Math.sin(clock * 2 + phase) * 0.07 + effort * 0.2;
            halo.rotation.set(Math.PI / 2 + Math.sin(clock * 1.7 + phase) * 0.15, 0, 0);
            halo.scale.setScalar(1 + effort * 0.7);
            hands.position.y = effort * 0.75;
        },
    };
};
