import * as THREE from 'three/webgpu';
import {
    cameraProjectionMatrix,
    cameraViewMatrix,
    float,
    max,
    mix,
    positionGeometry,
    step,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { layerBar } from '../../barGhosts.ts';
import type { ActorView } from '../renderer.ts';
import { createLayer, four, rgb, tint } from './instances.ts';

/** Sizes are in world units. */
const WIDTH = 1.2;
const THICKNESS = 0.14;
/** The barrier's bar, just above the health bar. */
const BARRIER = { at: 0.12, thickness: 0.08, color: 0xc4ecff };
/** Below it: what someone spends, such as sap, if that shows, and then a buff that fills up, such as static buildup. */
const LINE = { at: -0.12, thickness: 0.07 };
/** How much lower the second of them is. */
const NEXT_LINE = 0.085;
/** What is poisoned of the health, from its empty end, and how much of the health's own colour is gone there. */
const CLAIMED = { color: 0x7fc436, opacity: 0.85 };
/** How much of a thin bar's height its fill takes. */
const FILL = 0.6;
const EMPTY = 0x101018;
/** Enough for all four bars. */
const HEIGHT = 0.5;
/** For a bar that isn't there. */
const NONE = -1;

export type BarView = Pick<
    ActorView,
    'health' | 'healthGhost' | 'barrier' | 'meter' | 'resource' | 'claimed'
> & {
    x: number;
    height: number;
    z: number;
    scale: number;
    color: number;
};

/** Whether there is anything to show: nobody wants to see a full bar over everyone. */
export const hasBar = ({
    health = 1,
    healthGhost = health,
    barrier = 1,
    meter,
    claimed = 0,
}: BarView) =>
    health > 0 &&
    (Math.min(health, healthGhost) < 1 || barrier < 1 || meter !== undefined || claimed > 0);

/**
 * The bars above everyone, all drawn at once, as each thing drawn on its own costs time in a crowd.
 * One rectangle per actor faces the camera, and the shader paints its bars on it.
 */
export function createActorBars(scene: THREE.Scene) {
    const place = four('place');
    const parts = four('parts');
    const fill = four('fill');
    const change = four('change');
    const extra = four('extra');
    const spent = four('spent');

    const material = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
    });
    const size = vec2(WIDTH, HEIGHT);
    const spot = positionGeometry.xy.mul(size);
    const centre = cameraViewMatrix.mul(vec4(place.xyz, 1)).xyz;
    material.vertexNode = cameraProjectionMatrix.mul(
        vec4(centre.add(vec3(spot.mul(place.w), 0)), 1),
    );
    /** From left to right, 0 to 1. */
    const along = positionGeometry.x.add(0.5);
    const isWithin = (at: THREE.Node<'float'>, thickness: number) =>
        step(spot.y.sub(at).abs(), thickness / 2);
    const isFilled = (part: THREE.Node<'float'>) => step(along, part).mul(step(0.0001, part));
    const empty = tint(EMPTY);

    const isClaimed = isFilled(extra.w).mul(CLAIMED.opacity);
    const solid = mix(fill.xyz, tint(CLAIMED.color), isClaimed);
    const health = mix(mix(empty, change.xyz, isFilled(parts.y)), solid, isFilled(parts.x));
    const thin = (
        at: THREE.Node<'float'>,
        thickness: number,
        part: THREE.Node<'float'>,
        color: THREE.Node<'vec3'>,
    ) => {
        const isFill = isWithin(at, thickness * FILL).mul(isFilled(part));
        const isThere = isWithin(at, thickness).mul(step(0, part));
        return { color: mix(empty, color, isFill), opacity: isThere.mul(mix(0.8, 1, isFill)) };
    };
    const barrier = thin(float(BARRIER.at), BARRIER.thickness, parts.z, tint(BARRIER.color));
    const resource = thin(float(LINE.at), LINE.thickness, spent.w, spent.xyz);
    // In the first line, unless that is taken.
    const meterAt = float(LINE.at).sub(step(0, spent.w).mul(NEXT_LINE));
    const meter = thin(meterAt, LINE.thickness, parts.w, extra.xyz);
    const isHealth = isWithin(float(0), THICKNESS);
    const below = mix(meter.color, resource.color, step(0.001, resource.opacity));
    material.colorNode = mix(mix(below, barrier.color, step(0, spot.y)), health, isHealth);
    // Someone without bars is all zeros, and must stay invisible.
    material.opacityNode = max(
        max(isHealth, barrier.opacity),
        max(resource.opacity, meter.opacity),
    ).mul(fill.w);

    const layer = createLayer(
        scene,
        new THREE.PlaneGeometry(1, 1),
        material,
        ['place', 'parts', 'fill', 'change', 'extra', 'spent'],
        512,
    );
    // Over whatever glows.
    layer.mesh.renderOrder = 8;

    return {
        /** For this frame. */
        add(view: BarView): void {
            if (!hasBar(view)) return;
            const { x, height, z, scale, color, health: part = 1, meter: filling, resource } = view;
            const { solid, changing, color: changed } = layerBar(part, view.healthGhost ?? part);
            layer.add(
                [x, height, z, scale],
                [solid, changing, view.barrier ?? NONE, filling?.value ?? NONE],
                rgb(color, 1, 1),
                rgb(changed),
                rgb(filling?.color ?? 0, 1, view.claimed ?? 0),
                rgb(resource?.color ?? 0, 1, resource?.value ?? NONE),
            );
        },
        flush: () => layer.flush(),
    };
}
