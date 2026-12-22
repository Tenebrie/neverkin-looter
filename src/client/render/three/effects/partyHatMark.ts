import * as THREE from 'three/webgpu';
import { mix, positionGeometry, step } from 'three/tsl';
import type { Effect } from '../effects.ts';
import { createLayer, four, rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';

const COLORS = [0xff5cb8, 0x3ad0ff, 0xffc83a, 0x8aff6a];

/** A paper cone with stripes and a pompom. Everyone gets a colour of their own. */
export function createPartyHat(stage: Stage): Effect {
    const hats = stage.layer(createHats(stage.scene));
    return ({ id }) => {
        const main = rgb(COLORS[id % COLORS.length] ?? 0xffffff);
        const pompom = rgb(0xfff0c0, 1.2);
        return ({ position: { x, y }, radius, height = 1 }) => {
            const size = Math.min(1.1, Math.max(0.42, radius * 0.9));
            hats.add([x, height + size * 0.35, y, size], main);
            stage.glows.add([x, height + size * 0.9, y, size * 0.4], pompom);
        };
    };
}

/** `place` is the centre and height. */
function createHats(scene: THREE.Scene) {
    const place = four('place');
    const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.8, flatShading: true });
    material.positionNode = positionGeometry.mul(place.w).add(place.xyz);
    const stripes = step(0.5, positionGeometry.y.mul(4).add(positionGeometry.x.mul(1.5)).fract());
    const color = mix(four('main').xyz, four('main').xyz.mul(0.25).add(0.75), stripes);
    material.colorNode = color;
    material.emissiveNode = color.mul(0.35);
    return createLayer(scene, new THREE.ConeGeometry(0.36, 1, 9), material, ['place', 'main'], 256);
}
