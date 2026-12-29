import * as THREE from 'three/webgpu';
import {
    float,
    length,
    luminance,
    max,
    min,
    mix,
    pass,
    renderOutput,
    convertToTexture,
    screenUV,
    texture,
    uniform,
    uniformArray,
    vec2,
    vec3,
    vec4,
} from 'three/tsl';
import type BloomNode from 'three/examples/jsm/tsl/display/BloomNode.js';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import type { LookName } from '../../pictureLook.ts';
import { getLook } from '../../pictureLook.ts';
import { tunable, tunableColor } from '../../tuning.ts';
import type { AuraView } from '../renderer.ts';
import { createAuras } from './auras.ts';
import { ramp } from './colorRamp.ts';
import { canComputeGlow, ComputedGlow } from './computedGlow.ts';
import { tint } from './instances.ts';
import type { Mood } from '../../../sim/mood.ts';
import { createGroundFinder } from './groundFinder.ts';
import type { WornLook } from '../../../sim/vfx.ts';
import type { Vec2 } from '../../../sim/world.ts';
import { PICTURE_LOOKS, WORN_LOOKS } from './pictureLooks/allPictureLooks.ts';

const MAX_WAVES = 4;
/** How many pixels of the screen are one of the bent air, in each direction. */
const AIR_COARSENESS = 3;
/** More than anything shines. The glow spreads whatever it is given, so one invalid pixel would become a black square. */
const BRIGHTEST = 1000;

const exposure = tunable('picture.exposure', 1, {
    least: 0,
    most: 10,
    help: 'How bright the whole picture is',
});
const bloomStrength = tunable('bloom.strength', 0.14, {
    least: 0,
    most: 3,
    help: 'How much bright things glow',
});
const bloomRadius = tunable('bloom.radius', 0.5, {
    least: 0,
    most: 1,
    help: 'How far the glow reaches',
});
const bloomThreshold = tunable('bloom.threshold', 1, {
    least: 0,
    most: 10,
    help: 'How bright something has to be to glow',
});

const bloomInOnePass = tunable('bloom.inOnePass', 1, {
    least: 0,
    most: 1,
    help: 'Whether the glow is worked out in one pass, if WebGPU is there, or with 0 in twelve. Both look the same',
});

const gradeStrength = tunable('grade.strength', 1, {
    least: 0,
    most: 2,
    help: 'How much the colours are pulled together: calmer where they are pure and dark, and as they are where something shines',
});

const moodStrength = tunable('grade.mood', 1, {
    least: 0,
    most: 3,
    help: 'How much the picture leans towards the mood of a place, see `Mood`',
});

const wornStrength = tunable('look.worn', 1, {
    least: 0,
    most: 1,
    help: 'How much shows of a look that something you wear brings, such as under water',
});

/** Seconds that a look takes to come or go which something worn brings. */
const WORN_FADES = 1;

/** Bends the picture outwards. Sizes are parts of the screen's height. */
export interface Wave {
    /** On the screen, from 0 to 1, from the top left. */
    x: number;
    y: number;
    radius: number;
    strength: number;
}

/**
 * Colours are calmed from this much saturation on, from 0 to 1, and only as far as they are darker than a lamp. Warm ones
 * only by this part of it, as lamps against a cold night are what the light of the game is about.
 */
const CALMED = { from: 0.35, all: 1, share: 0.48, dark: 1, bright: 0.12, warm: 0.3 };
/** What shade leans towards: the night over the sea, nearly grey. */
const SHADE = 0x161a1e;

/**
 * One light over everything, as a painter glazes a picture. Paint that is as pure in the shade as in a lamp looks like
 * plastic, so shade loses most of its colour, and what glows keeps it.
 */
function grade(color: THREE.Node<'vec3'>, strength: THREE.Node<'float'>): THREE.Node<'vec3'> {
    const most = max(color.r, max(color.g, color.b)).toVar();
    const least = min(color.r, min(color.g, color.b));
    const pure = most.sub(least).div(max(most, 0.0001));
    const isDark = ramp(CALMED.dark, CALMED.bright, most);
    const isWarm = ramp(0, 0.35, color.r.sub(color.b).div(max(most, 0.0001)));
    const calm = ramp(CALMED.from, CALMED.all, pure)
        .mul(isDark)
        .mul(mix(1, CALMED.warm, isWarm))
        .mul(CALMED.share)
        .mul(strength);
    // Between how bright it is to the eye and its strongest part, or blue would turn black.
    const grey = luminance(color).add(most.mul(0.4)).div(1.25);
    const calmed = mix(color, vec3(grey), calm);
    const shade = ramp(0.12, 0, most).mul(0.35).mul(strength);
    return mix(calmed, tint(SHADE).mul(most.mul(9)), shade);
}

// For trying out a mood in the game, before it is written down for a place.
const moodShade = tunableColor(
    'mood.shade',
    0,
    'What the dark leans towards. As the place says if black',
);
const moodLight = tunableColor(
    'mood.light',
    0,
    'What the bright leans towards. As the place says if black',
);
const moodSky = tunableColor(
    'mood.sky',
    0,
    'What light the deepest shade has. As the place says if black',
);
const moodPurity = tunable('mood.purity', 0, {
    least: 0,
    most: 3,
    help: 'How pure colours are, where 1 is as usual. As the place says with 0',
});
const moodContrast = tunable('mood.contrast', 0, {
    least: 0,
    most: 2,
    help: 'How far apart dark and bright are, where 1 is as usual. As the place says with 0',
});
/** See `Mood.contrast`. */
const MIDDLE = 0.12;

/** A colour as it tints others: as bright as white to the eye, whatever it is, so that only its hue counts. */
const TINTED = 0.34;
function setTint(target: THREE.Vector3, hex: number, strength: number): void {
    const { r, g, b } = pickedColor.set(hex);
    const bright = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const by = TINTED * strength;
    const lean = (part: number) => 1 + (part / Math.max(bright, 0.001) - 1) * by;
    target.set(lean(r), lean(g), lean(b));
}
const pickedColor = new THREE.Color();

/** Leans the picture towards the mood of a place, apart from what shines in a strong colour of its own. */
function setMood(
    color: THREE.Node<'vec3'>,
    mood: Record<'shade' | 'light', THREE.Node<'vec3'>> &
        Record<'purity' | 'contrast', THREE.Node<'float'>>,
): THREE.Node<'vec3'> {
    const most = max(color.r, max(color.g, color.b));
    const least = min(color.r, min(color.g, color.b));
    const isOwn = ramp(0.6, 0.9, most.sub(least).div(max(most, 0.0001))).mul(ramp(0.3, 0.8, most));
    const bright = luminance(color);
    const leaning = mix(mood.shade, mood.light, ramp(0.01, 0.35, bright));
    // Around the brightness of a floor under a lamp, which stays.
    const apart = bright.div(MIDDLE).max(0.001).pow(mood.contrast.sub(1)).min(2);
    const tinted = mix(vec3(bright), color, mood.purity).max(0).mul(leaning).mul(apart);
    return mix(tinted, color, isOwn);
}

/** Where shade ends, as the strongest channel of a colour. What is brighter doesn't show the sky. */
const SHADED = 0.3;

/**
 * Lets the sky shine into the shade. The tone mapping squares what is darker than about 0.08, and so turns dark paint black
 * however much light falls on it. This is added rather than multiplied, as only that lifts it out of there.
 */
function lightShade(color: THREE.Node<'vec3'>, sky: THREE.Node<'vec3'>): THREE.Node<'vec3'> {
    const most = max(color.r, max(color.g, color.b));
    return color.add(sky.mul(most.div(SHADED).oneMinus().max(0)));
}

/** Draws the scene with glow, and shockwaves that bend the picture. */
export function createPost(
    renderer: THREE.WebGPURenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
) {
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = exposure.value;

    const aspect = uniform(1);
    const ground = createGroundFinder(camera);
    const auras = createAuras(() => ground.nodes.toGround(screenUV));
    const time = uniform(0);
    const fringe = uniform(0);
    const graded = uniform(1);
    /** How much of the look shows that something worn brings, and which one that is or was. */
    const wornShare = uniform(0);
    const worn: { look: WornLook | undefined; part: number } = { look: undefined, part: 0 };
    const fadeWorn = (look: WornLook | undefined, step: number): WornLook | undefined => {
        const way = look !== undefined && (worn.look ?? look) === look ? 1 : -1;
        worn.part = Math.min(1, Math.max(0, worn.part + (way * step) / WORN_FADES));
        if (way > 0 || worn.part === 0) worn.look = look;
        // Slow at both ends.
        wornShare.value = worn.part * worn.part * (3 - 2 * worn.part) * wornStrength.value;
        return worn.part > 0 ? worn.look : undefined;
    };
    const mood = {
        shade: uniform(new THREE.Vector3(1, 1, 1)),
        light: uniform(new THREE.Vector3(1, 1, 1)),
        purity: uniform(1),
        contrast: uniform(1),
        sky: uniform(new THREE.Vector3()),
    };
    const values = Array.from({ length: MAX_WAVES }, () => new THREE.Vector4());
    const waves = uniformArray<'vec4'>(values, 'vec4');

    const drawn = pass(scene, camera);
    // Only the smoothed picture is used. All samples of each pixel, with their depth, are up to 300 MB a
    // frame at 3456x1818, which would be written to memory for nothing.
    drawn.renderTarget.storeMultisampledColorBuffer = false;
    drawn.renderTarget.storeMultisampledDepthBuffer = false;
    const picture = drawn.getTextureNode();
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
    // Bent air is only drawn while there is any, and coarsely, as it has no fine detail.
    const airTarget = new THREE.RenderTarget(1, 1, {
        ...{ type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false },
    });
    const airShown = uniform(0);
    const air = texture(airTarget.texture, screenUV).xy.mul(airShown);
    const middle = screenUV.sub(0.5);
    const split = bend.mul(0.35).add(air.mul(0.1)).add(middle.mul(fringe));
    const at = screenUV.sub(bend).sub(air);
    const bent = vec3(
        picture.sample(at.add(split)).r,
        picture.sample(at).g,
        picture.sample(at.sub(split)).b,
    );
    const settings = [bloomStrength.value, bloomRadius.value, bloomThreshold.value] as const;
    const createPipeline = (glow: BloomNode | ComputedGlow) => {
        const leaning = setMood(grade(bent.max(0), graded), mood);
        // A lantern shines into the shade as well, so its glow comes last.
        const scenery = auras.paint(lightShade(leaning, mood.sky));
        const usual = vec4(scenery.add(glow.rgb), float(1));
        const create = (look: LookName | WornLook | undefined) => {
            const pipeline = new THREE.RenderPipeline(renderer);
            if (!look) {
                pipeline.outputNode = usual;
                return pipeline;
            }
            // Looks read the picture as a screen shows it, also around each pixel, so it is finished first.
            pipeline.outputColorTransform = false;
            const finished = convertToTexture(
                renderOutput(usual, renderer.toneMapping, renderer.outputColorSpace),
            );
            const read = (at: THREE.Node<'vec2'>) => finished.sample(at).level(float(0)).rgb;
            const finish = { read, aspect, time, ...ground.nodes };
            const drawn =
                look in WORN_LOOKS
                    ? mix(read(screenUV), WORN_LOOKS[look as WornLook].draw(finish), wornShare)
                    : PICTURE_LOOKS[look as LookName].draw(finish);
            pipeline.outputNode = vec4(drawn, float(1));
            return pipeline;
        };
        const known = new Map<LookName | WornLook | undefined, THREE.RenderPipeline>();
        return {
            glow,
            /** Prepared once it is needed, as each is a shader of its own. */
            getPipeline(look: LookName | WornLook | undefined): THREE.RenderPipeline {
                const pipeline = known.get(look) ?? create(look);
                known.set(look, pipeline);
                return pipeline;
            },
        };
    };
    /** With each way to work out the glow, once it is needed. */
    let inOnePass: ReturnType<typeof createPipeline> | undefined;
    let inMany: typeof inOnePass;
    const getPipeline = () =>
        bloomInOnePass.value > 0 && canComputeGlow(renderer)
            ? (inOnePass ??= createPipeline(new ComputedGlow(picture, BRIGHTEST, ...settings)))
            : (inMany ??= createPipeline(bloom(picture.max(0).min(BRIGHTEST), ...settings)));

    const size = new THREE.Vector2();
    const usualColor = new THREE.Color();
    const drawAir = (air: THREE.Scene): void => {
        renderer.getDrawingBufferSize(size);
        const [wide, high] = [size.x, size.y].map((side) => Math.ceil(side / AIR_COARSENESS));
        if (wide !== airTarget.width || high !== airTarget.height)
            airTarget.setSize(wide ?? 1, high ?? 1);
        const alpha = renderer.getClearAlpha();
        renderer.getClearColor(usualColor);
        renderer.setClearColor(0x000000, 0);
        renderer.setRenderTarget(airTarget);
        renderer.render(air, camera);
        renderer.setRenderTarget(null);
        renderer.setClearColor(usualColor, alpha);
    };

    return {
        /** `air` is what else bends the picture, if there is anything, see `createBentAir`. */
        render(
            shown: readonly Wave[],
            shake: number,
            air: THREE.Scene | undefined,
            place: Mood | undefined,
            byWearing: {
                look: WornLook | undefined;
                auras: readonly AuraView[];
                focus: Vec2;
                step: number;
            },
        ): void {
            aspect.value = window.innerWidth / window.innerHeight;
            fringe.value = shake * 0.012;
            graded.value = gradeStrength.value;
            const by = moodStrength.value;
            setTint(mood.shade.value, moodShade.value || (place?.shade ?? 0xffffff), by);
            setTint(mood.light.value, moodLight.value || (place?.light ?? 0xffffff), by);
            mood.purity.value = 1 + ((moodPurity.value || (place?.purity ?? 1)) - 1) * by;
            mood.contrast.value = 1 + ((moodContrast.value || (place?.contrast ?? 1)) - 1) * by;
            const { r, g, b } = pickedColor.set(moodSky.value || (place?.sky ?? 0));
            mood.sky.value.set(r, g, b).multiplyScalar(by);
            time.value = performance.now() / 1000;
            ground.follow();
            auras.update(byWearing.auras, byWearing.focus, byWearing.step);
            renderer.toneMappingExposure = exposure.value;
            const shownWith = getPipeline();
            const { glow } = shownWith;
            glow.strength.value = bloomStrength.value;
            glow.radius.value = bloomRadius.value;
            glow.threshold.value = bloomThreshold.value;
            for (const [i, value] of values.entries()) {
                const wave = shown[i];
                if (wave) value.set(wave.x, wave.y, wave.radius, wave.strength);
                else value.set(0, 0, 0, 0);
            }
            airShown.value = air ? 1 : 0;
            if (air) drawAir(air);
            const wornLook = fadeWorn(byWearing.look, byWearing.step);
            // What someone chose goes before what they wear.
            shownWith.getPipeline(getLook() ?? wornLook).render();
        },
    };
}
