import * as THREE from 'three/webgpu';
import { cameraPosition, mix, normalGeometry, normalize, positionGeometry, vec3 } from 'three/tsl';
import type { Effect } from '../effects.ts';
import { createGlowingMaterial, createLayer, four, rgb } from '../instances.ts';
import type { Stage } from '../stage.ts';
import { between } from '../stage.ts';

const DUST = 0x9a8fb0;
/** In world units. */
const SPACING = 0.6;
const GHOST_SECONDS = 0.28;
/** The part of the effect during which its owner leaves ghosts behind. The rest is for fading. */
const LEAVING = 0.55;

/** Ghosts of someone moving fast, and dust where they pushed off. */
export function createAfterimage(stage: Stage): Effect {
    const ghosts = stage.layer(createGhosts(stage.scene));

    return (effect) => {
        const { palette } = effect;
        const behind = { position: effect.position, facing: effect.facing + Math.PI };
        stage.burst('smoke', 8, behind, {
            speed: [1, 4.5],
            up: [0.2, 1],
            color: () => rgb(DUST, between(0.2, 0.4)),
            life: [0.3, 0.6],
            size: [0.25, 0.5],
            spread: 1.6,
            height: 0.15,
            drag: 4,
        });
        stage.burst('sparks', 14, behind, {
            speed: [2, 7],
            up: [0.5, 3],
            color: () => rgb(palette.main, between(1.2, 3)),
            life: [0.15, 0.4],
            size: [0.025, 0.05],
            spread: 1.2,
            drag: 4,
            gravity: 8,
            stretch: 0.04,
        });

        const [hot, main] = [rgb(palette.hot), rgb(palette.main)];
        const left: { x: number; y: number; start: number }[] = [];
        return ({ position: { x, y }, progress }) => {
            const last = left.at(-1);
            const isFar = !last || Math.hypot(x - last.x, y - last.y) >= SPACING;
            if (progress < LEAVING && isFar) left.push({ x, y, start: stage.clock });
            for (const ghost of left) {
                const age = (stage.clock - ghost.start) / GHOST_SECONDS;
                if (age < 1) ghosts.add([ghost.x, ghost.y, 1, age], hot, main);
            }
        };
    };
}

/** `place` is x, z, size and age, from 0 to 1. */
function createGhosts(scene: THREE.Scene) {
    const place = four('place');
    const material = createGlowingMaterial();
    material.side = THREE.FrontSide;
    const point = positionGeometry.mul(place.z).add(vec3(place.x, 0.8, place.y));
    material.positionNode = point;
    const towardsCamera = normalize(cameraPosition.sub(vec3(place.x, 0.8, place.y)));
    const rim = normalGeometry.dot(towardsCamera).clamp(0, 1).oneMinus();
    material.colorNode = mix(four('main').xyz, four('hot').xyz, rim.mul(0.5));
    material.opacityNode = rim.pow(1.5).mul(0.8).add(0.12).mul(place.w.oneMinus().pow(1.5));
    const shape = new THREE.CapsuleGeometry(0.44, 0.6, 6, 18);
    const layer = createLayer(scene, shape, material, ['place', 'hot', 'main'], 64);
    layer.mesh.renderOrder = 5;
    return layer;
}
