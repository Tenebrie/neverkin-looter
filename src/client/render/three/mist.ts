import * as THREE from 'three/webgpu';
import { length, positionWorld, uniform, vec2 } from 'three/tsl';
import { tunable } from '../../tuning.ts';
import { ramp } from './colorRamp.ts';
import { createFloorNoise } from './floorNoise.ts';
import { tint } from './instances.ts';
import type { LightMap } from './lightMap.ts';

// Mist that lies on the water and creeps over the decks: thin sheets above each other, which drift at paces of their own.
// Being real sheets, whatever stands in them hides what is behind it, and lamps light them up.

const amount = tunable('mist.amount', 1, {
    least: 0,
    most: 3,
    help: 'How thick the mist is. None with 0',
});
const glow = tunable('mist.glow', 1, {
    least: 0,
    most: 5,
    help: 'How much lamps light up the mist around them',
});

/** Where each sheet lies, in metres above the decks, and how much of the mist is in it. */
const SHEETS = [
    { height: -0.35, share: 1 },
    { height: 0.12, share: 0.75 },
    { height: 0.45, share: 0.6 },
    { height: 0.85, share: 0.45 },
    { height: 1.3, share: 0.3 },
    { height: 1.85, share: 0.18 },
] as const;
/** How far they reach around whoever is followed, which is past the edges of the screen. */
const WIDE = 90;
/** How much a single sheet hides at most. */
const THICKEST = 0.55;
/** Metres that the usual noise is stretched by, for the banks and for the wisps in them. */
const LARGER = { banks: 13, wisps: 4.2 };
/** It is thinner around whoever is followed, so that fights stay clear. In metres. */
const CLEARED = { from: 1.5, to: 7, left: 0.35 };
const COLOR = 0x6f8590;
/** The lamp above everyone's own character is brighter than the moon. */
const PLAIN = { town: 0.3, rift: 0.85 };
/** Drawn before everything else that can be seen through, so that effects and warnings are never behind it. */
const ORDER = -10;

export function createMist(light: LightMap) {
    const noise = createFloorNoise();
    const time = uniform(0);
    const thick = uniform(0);
    const shine = uniform(1);
    /** How bright it is away from all lamps, by what else shines on it. */
    const plain = uniform(0);
    const middle = uniform(new THREE.Vector2());
    const object = new THREE.Group();
    for (const [index, { height, share }] of SHEETS.entries()) {
        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
        const at = positionWorld.xz;
        // Each a little further along the way that one looks, so that their banks don't lie exactly over each other.
        const own = vec2(index * 3.7, index * 2.1);
        const banks = noise.at(
            at
                .add(own.mul(0.4))
                .div(LARGER.banks)
                .add(vec2(time.mul(0.012), time.mul(0.005))),
        );
        const wisps = noise.at(
            at
                .add(own)
                .div(LARGER.wisps)
                .add(vec2(time.mul(-0.03 - index * 0.004), time.mul(0.018))),
        );
        const shape = banks.x.add(banks.y.mul(0.45)).add(wisps.x.mul(0.5)).add(wisps.y.mul(0.28));
        const near = ramp(CLEARED.from, CLEARED.to, length(at.sub(middle)));
        const clear = near.mul(1 - CLEARED.left).add(CLEARED.left);
        const lit = light.at();
        // Not inside of walls, whose tops would seem to smoke.
        const outside = ramp(-0.1, 0.5, lit.a);
        material.opacityNode = ramp(-0.12, 0.34, shape)
            .mul(clear)
            .mul(outside)
            .mul(share * THICKEST)
            .mul(thick)
            .clamp(0, 0.8);
        material.colorNode = tint(COLOR).mul(plain).add(lit.rgb.mul(shine).mul(0.3).min(1.2));
        const sheet = new THREE.Mesh(
            new THREE.PlaneGeometry(WIDE, WIDE).rotateX(-Math.PI / 2),
            material,
        );
        sheet.position.y = height;
        sheet.renderOrder = ORDER + index * 0.1;
        sheet.frustumCulled = false;
        object.add(sheet);
    }
    return {
        object,
        /** `isMisty` says whether this is a place for it. */
        show(
            focus: Readonly<{ x: number; y: number }>,
            clock: number,
            isMisty: boolean,
            isInRift: boolean,
        ): void {
            object.visible = isMisty && amount.value > 0;
            object.position.set(focus.x, 0, focus.y);
            middle.value.set(focus.x, focus.y);
            time.value = clock;
            thick.value = amount.value;
            shine.value = glow.value;
            plain.value = isInRift ? PLAIN.rift : PLAIN.town;
        },
    };
}
