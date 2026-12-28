import * as THREE from 'three/webgpu';
import { cos, positionGeometry, sin, varying, vec2, vec3 } from 'three/tsl';
import { createLayer, four } from './instances.ts';

/** What is on the floor at one point: light that is added, and how bright the floor is under it, where 1 is as usual. */
export interface FloorPaint {
    light: THREE.Node<'vec3'>;
    floor: THREE.Node<'float'>;
}

/** Its colour is light that is added, and its opacity how much of the floor's own look is left, which may be more than all. */
export const createFloorMaterial = () =>
    new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.SrcAlphaFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
    });

/**
 * Changes how the floor itself looks: darker, brighter, or lit in a colour. What is painted on it, its seams and its
 * shadows stay as they are, so it fits every floor. `place` is x, z, half the length and the angle, and the first
 * number of `shape` is half the width. In `point`, the middle is at (0, 0) and the edges are at 1. Drawn below all
 * other effects, in their `order`.
 */
export function createFloorPaint(
    scene: THREE.Scene,
    {
        height,
        order,
        names,
        capacity,
    }: {
        height: number;
        order: number;
        names: readonly string[];
        capacity: number;
    },
    paint: (point: THREE.Node<'vec2'>, metres: THREE.Node<'vec2'>) => FloorPaint,
) {
    const material = createFloorMaterial();
    const [place, shape] = [four('place'), four('shape')];
    const corner = positionGeometry.xy.mul(2).mul(vec2(place.z, shape.x));
    material.positionNode = vec3(
        place.x.add(corner.x.mul(cos(place.w))).sub(corner.y.mul(sin(place.w))),
        height,
        place.y.add(corner.x.mul(sin(place.w))).add(corner.y.mul(cos(place.w))),
    );
    const point = varying(positionGeometry.xy.mul(2));
    const { light, floor } = paint(point, point.mul(vec2(place.z, shape.x)));
    material.colorNode = light;
    material.opacityNode = floor;
    // Hardly any more than the circle that is painted, as every pixel of it costs.
    const around = new THREE.CircleGeometry(0.5 / Math.cos(Math.PI / 14), 14);
    const layer = createLayer(scene, around, material, ['place', 'shape', ...names], capacity);
    layer.mesh.renderOrder = order;
    return layer;
}
