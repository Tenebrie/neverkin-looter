import * as THREE from 'three/webgpu';
import { attribute, fract, positionWorld } from 'three/tsl';
import { ramp } from './colorRamp.ts';
import type { LightMap } from './lightMap.ts';

/** Before all else that one can see through but water, as effects are above it. */
export const GLASS_ORDER = -9;

/**
 * Panes of glass, whose shapes have their colour as an attribute. They add a little light to what is behind them, and
 * never darken it, so that nobody can hide behind one.
 */
export function createGlassMaterial(light: LightMap) {
    const material = new THREE.MeshBasicNodeMaterial({
        ...{ transparent: true, depthWrite: false, side: THREE.DoubleSide },
        blending: THREE.AdditiveBlending,
    });
    // Broad bands of light across it, at a slant, as on a shop window.
    const slant = positionWorld.x.add(positionWorld.z).add(positionWorld.y.mul(0.8));
    const along = fract(slant.mul(0.23));
    const band = ramp(0.6, 0.62, along).mul(ramp(0.98, 0.96, along));
    material.colorNode = attribute<'vec3'>('color', 'vec3').mul(light.at().rgb.mul(0.35).add(0.12));
    material.opacityNode = band.mul(0.32).add(0.16);
    return material;
}
