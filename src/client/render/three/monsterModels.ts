import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ActorView } from '../renderer.ts';
import type { CreateShape } from './actorModels.ts';

// There can be many of these, so everything that moves together and has the same colour is one mesh.

type Place = readonly [number, number, number];

/** A shape that is turned first, and then moved. */
function part(geometry: THREE.BufferGeometry, at: Place, turn: Place = [0, 0, 0]) {
    const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn));
    return geometry.applyMatrix4(matrix.setPosition(...at));
}

const join = (material: THREE.Material, ...parts: THREE.BufferGeometry[]) =>
    // Some shapes have an index and others don't, and only the same kind can be joined.
    new THREE.Mesh(
        mergeGeometries(parts.map((shape) => (shape.index ? shape.toNonIndexed() : shape))),
        material,
    );

const ball = (radius: number, detail = 14) => new THREE.SphereGeometry(radius, detail, detail - 4);

/** From 0 to 1 during the wind-up, and quickly back to 0 after it. */
function getEffort(pose: ActorView['pose']): number {
    if (!pose) return 0;
    return pose.progress < 0 ? 1 + pose.progress : Math.max(0, 1 - pose.progress * 4);
}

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
