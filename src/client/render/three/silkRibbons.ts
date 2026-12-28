import * as THREE from 'three/webgpu';
import { cos, float, mix, sin, uv, vec3 } from 'three/tsl';
import { ramp } from './colorRamp.ts';
import { createLayer, createSheerMaterial, four, tint } from './instances.ts';
import { createRibbon } from './ribbon.ts';

const TURN = Math.PI * 2;

/** What thin silk shimmers with, besides the colour of its theme, unless an element has dyed it. */
const ROSE = 0xff9ad0;
const SKY = 0x86c8ff;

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

/** Never quite edge-on, or it would vanish. Gathered where a hand holds it, as cloth is in a fist, and narrower at its tip. */
const getWidth = (
    part: THREE.Node<'float'>,
    twist: THREE.Node<'float'>,
    width: THREE.Node<'float'>,
) =>
    width
        .mul(cos(twist).abs().mul(0.72).add(0.28))
        .mul(ramp(0, 0.36, part).mul(0.9).add(0.1))
        .mul(ramp(1, 0.86, part).mul(0.75).add(0.25));

function paintSilk(
    material: THREE.MeshBasicNodeMaterial,
    twist: THREE.Node<'float'>,
    brightness: THREE.Node<'float'>,
    clock: THREE.Node<'float'>,
) {
    const across = uv().y.mul(2).sub(1).abs();
    const along = uv().x;
    // Two gratings that hardly differ: where they cross, slow waves run over the cloth.
    const one = sin(uv().y.mul(46).add(along.mul(60)));
    const two = sin(uv().y.mul(41).add(along.mul(68)).add(twist.mul(2)));
    const moire = one.mul(two).mul(0.5).add(0.5);
    const turned = sin(twist).mul(0.5).add(0.5);
    const [main, hot] = [four('main').xyz, four('hot').xyz];
    const dyed = four('main').w;
    const silk = mix(
        mix(tint(SKY), main, turned.mul(2).clamp(0, 1)),
        tint(ROSE),
        ramp(0.6, 1, turned).mul(0.8),
    );
    const hem = ramp(0.72, 0.92, across);
    const fold = sin(twist).abs().max(0).pow(3);
    const light = moire.mul(0.4).add(0.35).add(fold.mul(0.6));
    const plain = mix(silk.mul(light), hot, hem.mul(0.55).add(fold.mul(0.25)));
    // An element runs through the cloth in long tongues, from the deepest of its colour to the brightest.
    const drift = uv()
        .y.mul(5)
        .add(sin(along.mul(9).sub(clock.mul(5))).mul(0.9));
    const tongues = sin(drift.add(along.mul(5)).sub(clock.mul(7)))
        .mul(sin(drift.mul(1.7).sub(along.mul(13)).add(clock.mul(4))))
        .mul(0.5)
        .add(0.5);
    const deep = main.mul(main).mul(0.55);
    const heat = tongues.mul(0.75).add(moire.mul(0.25)).add(hem.mul(0.2));
    const burning = mix(mix(deep, main, ramp(0.2, 0.6, heat)), hot, ramp(0.68, 1, heat).mul(0.85));
    const color = mix(plain, burning, dyed);
    const cut = ramp(1, 0.95, across);
    // It thins out towards its tip rather than being cut off. The other end is narrow enough to just begin.
    const whole = ramp(0, 0.025, along).mul(ramp(1, 0.72, along));
    material.colorNode = color.mul(brightness).mul(cut).mul(whole);
    // Orange light on blue ground is pink, so what is dyed hides more of the ground.
    material.opacityNode = cut
        .mul(brightness.clamp(0, 1))
        .mul(whole)
        .mul(mix(float(0.55), 0.75, dyed));
}

/**
 * Ribbons between two points. `from` is a point and a seed, `to` a point and the time in seconds.
 * `part` is the piece of the way that is there, from where to where, then its width and brightness.
 * `bend` is how high it arches, or sags if negative, how far it bows aside, and how far it waves.
 */
export function createSilkLines(scene: THREE.Object3D) {
    const [from, to, piece, bend] = [four('from'), four('to'), four('piece'), four('bend')];
    const material = createSheerMaterial();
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
    paintSilk(material, twistAt(uv().x), piece.w, to.w);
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
    const material = createSheerMaterial();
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
    paintSilk(material, twistAt(uv().x), state.z, state.x);
    const strip = new THREE.PlaneGeometry(1, 1, 56, 1);
    const names = ['place', 'reach', 'state', 'wave', 'hot', 'main'];
    const layer = createLayer(scene, strip, material, names, 128);
    layer.mesh.renderOrder = 4;
    return layer;
}

/**
 * Ribbons through four points, evenly spread from the hand to the tip, so they bend however whoever draws them
 * wants. The fourth numbers of the points are a seed, the time in seconds, the width and the brightness.
 */
export function createSilkWhips(scene: THREE.Object3D) {
    const [hand, near, far, tip] = [four('hand'), four('near'), four('far'), four('tip')];
    const material = createSheerMaterial();
    const twistAt = (part: THREE.Node<'float'>) => getTwist(part, hand.w, near.w);
    material.vertexNode = createRibbon(
        (part) => {
            // The one curve of its kind that goes through all four.
            const [a, b, c] = [part, part.sub(1 / 3), part.sub(2 / 3)];
            const d = part.sub(1);
            const point = hand.xyz
                .mul(b.mul(c).mul(d).mul(-4.5))
                .add(near.xyz.mul(a.mul(c).mul(d).mul(13.5)))
                .add(far.xyz.mul(a.mul(b).mul(d).mul(-13.5)))
                .add(tip.xyz.mul(a.mul(b).mul(c).mul(4.5)));
            const wave = sin(part.mul(10).add(hand.w.mul(23)).sub(near.w.mul(16)))
                .mul(part)
                .mul(0.07);
            return vec3(point.x, point.y.add(wave).max(0.05), point.z);
        },
        (part) => getWidth(part, twistAt(part), far.w),
    );
    paintSilk(material, twistAt(uv().x), tip.w, near.w);
    const strip = new THREE.PlaneGeometry(1, 1, 56, 1);
    const names = ['hand', 'near', 'far', 'tip', 'hot', 'main'];
    const layer = createLayer(scene, strip, material, names, 128);
    layer.mesh.renderOrder = 4;
    return layer;
}
