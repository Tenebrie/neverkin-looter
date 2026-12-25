import * as THREE from 'three/webgpu';
import { mix, uv } from 'three/tsl';
import { ramp } from './colorRamp.ts';
import { createLayer, four } from './instances.ts';
import { createRibbon } from './ribbon.ts';

/**
 * What is left to see of something too fast to see: a soft band that begins as nothing, though at its full
 * width, and is thickest in front. It hides some of what is behind it. `from` is a point and half its width, `to`
 * a point and how much of it there is, from 0 to 1.
 */
export function createBlurStreaks(scene: THREE.Object3D) {
    const [from, to, hot, main] = [four('from'), four('to'), four('hot'), four('main')];
    const material = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    material.vertexNode = createRibbon(
        (part) => mix(from.xyz, to.xyz, part),
        () => from.w,
    );
    const along = uv().x;
    const across = uv().y.mul(2).sub(1).abs();
    const there = ramp(0, 0.5, along)
        .mul(ramp(1, 0.86, along))
        .mul(ramp(1, 0.1, across))
        .mul(to.w);
    const color = mix(main.xyz, hot.xyz, ramp(0.45, 0.95, along).mul(ramp(0.8, 0, across)));
    material.colorNode = color.mul(there);
    material.opacityNode = there.mul(0.75);
    const layer = createLayer(
        scene,
        new THREE.PlaneGeometry(1, 1),
        material,
        ['from', 'to', 'hot', 'main'],
        256,
    );
    layer.mesh.renderOrder = 6;
    return layer;
}
