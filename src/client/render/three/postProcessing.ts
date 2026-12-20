import * as THREE from 'three/webgpu';
import {
    float,
    length,
    max,
    pass,
    screenUV,
    uniform,
    uniformArray,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { ramp } from './colorRamp.ts';

const MAX_WAVES = 4;

/** Bends the picture outwards. Sizes are parts of the screen's height. */
export interface Wave {
    /** On the screen, from 0 to 1, from the top left. */
    x: number;
    y: number;
    radius: number;
    strength: number;
}

/** Draws the scene with glow, shockwaves that bend the picture, and darker corners. */
export function createPost(
    renderer: THREE.WebGPURenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
) {
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1;

    const aspect = uniform(1);
    const fringe = uniform(0);
    const values = Array.from({ length: MAX_WAVES }, () => new THREE.Vector4());
    const waves = uniformArray<'vec4'>(values, 'vec4');

    const picture = pass(scene, camera).getTextureNode();
    let bend: THREE.Node<'vec2'> = vec2(0, 0);
    for (let i = 0; i < MAX_WAVES; i++) {
        const wave = waves.element(i) as unknown as THREE.Node<'vec4'>;
        const away = screenUV.sub(wave.xy).mul(vec2(aspect, 1));
        const distance = length(away);
        const width = max(wave.z.mul(0.35), 0.001);
        const band = ramp(1, 0, distance.sub(wave.z).abs().div(width));
        const push = away.div(max(distance, 0.001)).mul(band).mul(wave.w);
        bend = bend.add(push.div(vec2(aspect, 1)));
    }
    const middle = screenUV.sub(0.5);
    const split = bend.mul(0.35).add(middle.mul(fringe));
    const at = screenUV.sub(bend);
    const bent = vec3(
        picture.sample(at.add(split)).r,
        picture.sample(at).g,
        picture.sample(at.sub(split)).b,
    );
    const glow = bloom(picture, 0.14, 0.5, 1);
    const corners = ramp(1.05, 0.35, length(middle.mul(vec2(1.1, 1))))
        .mul(0.45)
        .add(0.55);
    const pipeline = new THREE.RenderPipeline(renderer);
    pipeline.outputNode = vec4(bent.add(glow.rgb).mul(corners), float(1));

    return {
        render(shown: readonly Wave[], shake: number): void {
            aspect.value = window.innerWidth / window.innerHeight;
            fringe.value = shake * 0.012;
            for (const [i, value] of values.entries()) {
                const wave = shown[i];
                if (wave) value.set(wave.x, wave.y, wave.radius, wave.strength);
                else value.set(0, 0, 0, 0);
            }
            pipeline.render();
        },
    };
}
