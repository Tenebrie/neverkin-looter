import * as THREE from 'three/webgpu';
import { atan, float, mix, mx_noise_float, positionGeometry, sin, uniform, vec3 } from 'three/tsl';
import { ramp } from '../colorRamp.ts';
import { tint } from '../instances.ts';
import type { BuildModel, BuiltModel } from '../modelParts.ts';

// The outline and lean of the opening in `scripts/slackwaterRiftGate.py`, which it has to fill.
const HALF_WIDTH = 1.3;
const HEIGHT = 3.2;
/** How much of the upper corners is cut off, across and down. */
const CORNER = { width: 0.55, height: 0.6 };
/** It leans back, to face the camera. */
const LEAN = -0.35;

/** How long it takes to open, in seconds. */
const OPENING = 0.9;

const waters = new Map<number, ReturnType<typeof createWater>>();

/** Kept for the next portal of the same colour, because preparing a shader is slow. */
function getWater(color: number) {
    const known = waters.get(color) ?? createWater(color);
    waters.set(color, known);
    return known;
}

/** The sea stood upright: dark and slowly turning, with light behind it that comes through its folds. */
function createWater(color: number) {
    const time = uniform(0);
    const point = positionGeometry.xy.div(vec3(HALF_WIDTH, HEIGHT / 2, 1).xy);
    const distance = point.length();
    const clouds = mx_noise_float(vec3(point.mul(vec3(1.7, 2.1, 1).xy), time.mul(0.35)));
    const spiral = atan(point.y, point.x)
        .mul(2)
        .add(distance.mul(6))
        .sub(time.mul(1.5))
        .add(clouds.mul(3));
    const arms = sin(spiral).mul(0.5).add(0.5);
    // Where the light bends in the water, as thin bright lines.
    const ripples = mx_noise_float(
        vec3(point.mul(vec3(3, 4.2, 1).xy).add(clouds.mul(0.6)), time.mul(0.5)),
    );
    const glints = float(1).sub(ripples.abs().mul(7)).clamp(0, 1).pow(2);
    const heart = ramp(0.75, 0, distance);
    const light = arms.pow(2).mul(0.55).add(heart.mul(0.5)).add(glints.mul(0.22));

    const material = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
    });
    // Deeper than its colour, which is as pale as the light that it gives.
    const deep = tint(color).pow(1.7);
    const lit = mix(deep.mul(0.1), deep.mul(1.35), light.clamp(0, 1));
    const bright = heart.mul(arms).mul(0.45).add(glints.mul(arms).mul(0.22));
    material.colorNode = mix(lit, vec3(0.8, 1, 0.78), bright.clamp(0, 0.7));
    // One can almost see through where it is dark.
    material.opacityNode = light.mul(0.5).add(0.78).clamp(0, 1);
    return { material, time };
}

/** Around the middle, so that it opens from there. */
function createOutline(): THREE.Shape {
    const top = HEIGHT / 2;
    const outline = new THREE.Shape();
    outline.moveTo(-HALF_WIDTH, -top);
    outline.lineTo(HALF_WIDTH, -top);
    outline.lineTo(HALF_WIDTH, top - CORNER.height);
    outline.lineTo(HALF_WIDTH - CORNER.width, top);
    outline.lineTo(CORNER.width - HALF_WIDTH, top);
    outline.lineTo(-HALF_WIDTH, top - CORNER.height);
    return outline;
}

/**
 * A standing sheet of the sea with light behind it, from the origin up. It parts from a slit in the
 * middle when it is first drawn.
 */
export function createPortalSheet(color: number): NonNullable<BuiltModel['moving']> {
    const { material, time } = getWater(color);
    const sheet = new THREE.Mesh(new THREE.ShapeGeometry(createOutline()), material);
    sheet.position.y = HEIGHT / 2;
    sheet.renderOrder = 3;
    const leaning = new THREE.Group();
    leaning.rotation.x = LEAN;
    leaning.add(sheet);
    const object = new THREE.Group();
    object.add(leaning);
    let start: number | undefined;
    return {
        object,
        update(clock) {
            time.value = clock;
            start ??= clock;
            const part = Math.min(1, Math.max(0, (clock - start) / OPENING));
            // First a line of light, then wide.
            const eased = 1 - (1 - part) ** 3;
            sheet.scale.set(Math.max(0.02, eased ** 2), Math.min(1, 0.2 + eased * 1.2), 1);
        },
    };
}

/** What fills the gate in town while a rift is open. The gate itself is a prop. */
export const portal: BuildModel = ({ color }) => ({
    moving: createPortalSheet(color),
    lightAt: new THREE.Vector3(0, 1.7, 0.4),
});
