import * as THREE from 'three/webgpu';
import { cos, mix, sin, uv, vec3 } from 'three/tsl';
import { ramp } from './colorRamp.ts';
import { createLayer, four, tint } from './instances.ts';
import { createRibbon } from './ribbon.ts';

const TURN = Math.PI * 2;

/** What thin silk shimmers with, besides the colour of its theme. */
const ROSE = 0xff9ad0;
const SKY = 0x86c8ff;

/**
 * Lies between glowing and see-through: its light is added in full, and it hides half of what is
 * behind it. So it reads as cloth on bright ground, and as light on dark ground.
 */
function createSilkMaterial() {
    const material = new THREE.MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    return material;
}

/** How a ribbon turns around itself on its way, in radians, for its width and its shimmer. */
const getTwist = (
    part: THREE.Node<'float'>,
    seed: THREE.Node<'float'>,
    clock: THREE.Node<'float'>,
) =>
    sin(part.mul(7).add(seed.mul(17)).sub(clock.mul(2.3)))
        .mul(1.1)
        .add(part.mul(4))
        .add(seed.mul(9));

/** Never quite edge-on, or it would vanish. Pointed at both ends. */
const getWidth = (
    part: THREE.Node<'float'>,
    twist: THREE.Node<'float'>,
    width: THREE.Node<'float'>,
) =>
    width
        .mul(cos(twist).abs().mul(0.72).add(0.28))
        .mul(ramp(0, 0.06, part))
        .mul(ramp(1, 0.86, part).mul(0.75).add(0.25));

function paintSilk(
    material: THREE.MeshBasicNodeMaterial,
    twist: THREE.Node<'float'>,
    brightness: THREE.Node<'float'>,
) {
    const across = uv().y.mul(2).sub(1).abs();
    const along = uv().x;
    // Two gratings that hardly differ: where they cross, slow waves run over the cloth.
    const one = sin(uv().y.mul(46).add(along.mul(60)));
    const two = sin(uv().y.mul(41).add(along.mul(68)).add(twist.mul(2)));
    const moire = one.mul(two).mul(0.5).add(0.5);
    const turned = sin(twist).mul(0.5).add(0.5);
    const silk = mix(
        mix(tint(SKY), four('main').xyz, turned.mul(2).clamp(0, 1)),
        tint(ROSE),
        ramp(0.6, 1, turned).mul(0.8),
    );
    const hem = ramp(0.72, 0.92, across);
    const fold = sin(twist).abs().max(0).pow(3);
    const light = moire.mul(0.4).add(0.35).add(fold.mul(0.6));
    const color = mix(silk.mul(light), four('hot').xyz, hem.mul(0.55).add(fold.mul(0.25)));
    const cut = ramp(1, 0.95, across);
    material.colorNode = color.mul(brightness).mul(cut);
    material.opacityNode = cut.mul(brightness.clamp(0, 1)).mul(0.55);
}

/**
 * Ribbons between two points. `from` is a point and a seed, `to` a point and the time in seconds.
 * `part` is the piece of the way that is there, from where to where, then its width and brightness.
 * `bend` is how high it arches, or sags if negative, how far it bows aside, and how far it waves.
 */
export function createSilkLines(scene: THREE.Object3D) {
    const [from, to, piece, bend] = [four('from'), four('to'), four('piece'), four('bend')];
    const material = createSilkMaterial();
    const span = to.xyz.sub(from.xyz);
    const sideways = vec3(span.z.negate(), 0, span.x).div(span.xz.length().max(0.001));
    const twistAt = (part: THREE.Node<'float'>) => getTwist(part, from.w, to.w);
    material.vertexNode = createRibbon(
        (step) => {
            const part = mix(piece.x, piece.y, step);
            const loose = sin(part.clamp(0, 1).mul(Math.PI));
            const wave = sin(part.mul(11).add(from.w.mul(23)).sub(to.w.mul(6))).mul(bend.z);
            const point = from.xyz
                .add(span.mul(part))
                .add(sideways.mul(loose.mul(bend.y.add(wave))))
                .add(vec3(0, loose.mul(bend.x.add(wave.mul(0.5))), 0));
            return vec3(point.x, point.y.max(0.04), point.z);
        },
        (step) => getWidth(step, twistAt(step), piece.z),
    );
    paintSilk(material, twistAt(uv().x), piece.w);
    const strip = new THREE.PlaneGeometry(1, 1, 56, 1);
    const names = ['from', 'to', 'piece', 'bend', 'hot', 'main'];
    const layer = createLayer(scene, strip, material, names, 128);
    layer.mesh.renderOrder = 4;
    return layer;
}

/**
 * Ribbons around a point. `place` is x, height, z and a seed. `reach` is how far out it begins and
 * ends, and at which angles. `state` is the time in seconds, width, brightness, and how much higher
 * its end is. `wave` is how far it waves in and out, and up and down.
 */
export function createSilkArcs(scene: THREE.Object3D) {
    const [place, reach, state, wave] = [four('place'), four('reach'), four('state'), four('wave')];
    const material = createSilkMaterial();
    const twistAt = (part: THREE.Node<'float'>) => getTwist(part, place.w, state.x);
    material.vertexNode = createRibbon(
        (part) => {
            const angle = mix(reach.z, reach.w, part);
            const swing = sin(part.mul(9).add(place.w.mul(TURN)).sub(state.x.mul(5)));
            const out = mix(reach.x, reach.y, part).add(swing.mul(wave.x).mul(part));
            const up = place.y.add(state.w.mul(part)).add(
                cos(part.mul(8).add(place.w.mul(9)))
                    .mul(wave.y)
                    .mul(part),
            );
            return vec3(
                place.x.add(cos(angle).mul(out)),
                up.max(0.05),
                place.z.add(sin(angle).mul(out)),
            );
        },
        (part) => getWidth(part, twistAt(part), state.y),
    );
    paintSilk(material, twistAt(uv().x), state.z);
    const strip = new THREE.PlaneGeometry(1, 1, 56, 1);
    const names = ['place', 'reach', 'state', 'wave', 'hot', 'main'];
    const layer = createLayer(scene, strip, material, names, 128);
    layer.mesh.renderOrder = 4;
    return layer;
}
