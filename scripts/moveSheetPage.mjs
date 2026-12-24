// Runs in the browser for scripts/moveSheet.mjs: has one body do one move with one weapon, frame by
// frame as in the game, and draws some moments of it side by side. The game's own files come from the
// script's server, which only strips their types, so this shows what the renderer does right now.
import * as THREE from 'three/webgpu';
import { vec3 } from 'three/tsl';
import {
    createActorModel,
    disposeActorModel,
    placeBody,
} from '/src/client/render/three/actorModels.ts';
import { dressActor } from '/src/client/render/three/wornModels.ts';
import { createShownPose } from '/src/client/shownPose.ts';

/** Pixels of one moment. */
const TILE = { width: 230, height: 210 };
const STEP = 1 / 120;
/** Someone stands still for this long first, so that everything about them has settled. */
const SETTLE = 1.2;
/** How fast someone runs into a move, in metres a second. */
const RUN = 7;
/** As in threeRenderer.ts: how steeply the game's camera looks down, in degrees. */
const GAME_ANGLE = 57;
/** Looked at from their right, and from the game's camera while they face a little towards it. */
const VIEWS = {
    side: { steep: 4, around: 0 },
    game: { steep: GAME_ANGLE, around: -0.7 },
};
/** Bodies with four legs need more room. */
const SIZES = { person: { tall: 2.8, middle: 1.12 }, deer: { tall: 4.1, middle: 1.55 } };

const renderer = new THREE.WebGPURenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(TILE.width, TILE.height);
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2b3440);
scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x4a4038, 2.2));
const sun = new THREE.DirectionalLight(0xffe6c4, 3.2);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
scene.add(sun, sun.target);
const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2),
    new THREE.MeshStandardNodeMaterial({ color: 0x4d5a62, roughness: 1 }),
);
floor.receiveShadow = true;
// Lines half a metre apart, which show whether feet slide.
const lines = new THREE.GridHelper(80, 160, 0x7b8a94, 0x64727c);
lines.position.y = 0.002;
scene.add(floor, lines);
const camera = new THREE.PerspectiveCamera(24, TILE.width / TILE.height, 0.1, 100);

const createMaterial = (color) => {
    const material = new THREE.MeshStandardNodeMaterial({ color, roughness: 0.6 });
    material.emissiveNode = NO_GLOW;
    return material;
};
const NO_GLOW = vec3(0);

function look({ steep, around }, { x, z }, { tall, middle }) {
    const angle = THREE.MathUtils.degToRad(steep);
    const distance = tall / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position
        .set(
            Math.sin(around) * Math.cos(angle),
            Math.sin(angle),
            Math.cos(around) * Math.cos(angle),
        )
        .multiplyScalar(distance)
        .add(new THREE.Vector3(x, middle, z));
    camera.lookAt(x, middle, z);
    sun.position.set(x + 2, 7, z + 4);
    sun.target.position.set(x, 0, z);
}

/**
 * Draws a strip for each view, as pictures, with what is under each moment. `parts` are done one after
 * the other: a move from `from` to `to`, both between -1 and 1, or running or standing for some
 * `seconds`. Moments are taken from the last part, at the given `progress` of a move, or evenly over
 * the time around the start of it if `isTransition`.
 */
export async function drawMove({ body, weapon, offWeapon, parts, moments, lasts, isTransition }) {
    await renderer.init();
    const deer = body.startsWith('dryad');
    const size = SIZES[deer ? 'deer' : 'person'];
    const source = { name: body, color: 0x6fca4f, height: deer ? 3.1 : 2 };
    let made;
    try {
        made = createActorModel(source, 0.5, NO_GLOW);
    } catch (error) {
        throw new Error(`Is there a body ${body}? ${error.message}`, { cause: error });
    }
    const model = { ...made, worn: [], lit: [] };
    const shown = createShownPose();
    const dress = (name, isLeft) => {
        if (!name) return [];
        shown.show({ weapon: name, isLeft });
        return shown.apply({ worn: [] }, 0).worn;
    };
    dressActor(model, [...dress(weapon, false), ...dress(offWeapon, true)], createMaterial);
    scene.add(model.body);

    const frames = [{ seconds: SETTLE }, ...parts].flatMap((part, index) => {
        const isLast = index === parts.length;
        if (!part.move)
            return Array.from({ length: Math.round(part.seconds / STEP) }, () => ({
                speed: part.isRunning ? RUN : 0,
                isLast,
            }));
        const made = [];
        let progress = part.from ?? -1;
        while (progress < (part.to ?? 1)) {
            made.push({
                pose: { name: part.move, progress },
                speed: part.isRunning ? RUN : 0,
                isLast,
            });
            progress += STEP / (progress < 0 ? lasts.windup : lasts.recovery);
        }
        return made;
    });
    const start = frames.findIndex(({ isLast }) => isLast);
    // The rest that follows, so that the way back can be seen as well.
    const after = Array.from({ length: Math.round(0.5 / STEP) }, () => ({ speed: 0 }));
    const all = [...frames, ...after];
    const span = (lasts.windup + lasts.recovery) * 1.15;
    const wanted = moments.map((moment) => {
        if (isTransition) return start - 1 + Math.round((moment * span) / STEP);
        if (moment > 1) return frames.length + Math.round((moment - 1) / STEP);
        const isPast = all.map(
            ({ pose, isLast }) =>
                isLast && pose && pose.progress > moment - STEP / lasts.windup / 2,
        );
        return isPast.includes(true) ? isPast.indexOf(true) : frames.length - 1;
    });

    const strips = Object.fromEntries(
        Object.keys(VIEWS).map((name) => {
            const canvas = document.createElement('canvas');
            canvas.width = TILE.width * moments.length;
            canvas.height = TILE.height;
            return [name, canvas];
        }),
    );
    const captions = [];
    const position = { x: 0, y: 0 };
    let clock = 0;
    for (const [index, { pose, speed }] of all.entries()) {
        clock += STEP;
        position.x += speed * STEP;
        const given = pose && { ...pose, lasts };
        placeBody(model, position, 0, 0.5, given);
        model.sway?.(clock, STEP, 0, given, 1, 1);
        for (const [at, frame] of wanted.entries()) {
            if (frame !== index) continue;
            captions[at] = pose ? pose.progress.toFixed(2) : speed > 0 ? 'running' : 'rest';
            for (const [name, view] of Object.entries(VIEWS)) {
                look(view, { x: position.x, z: position.y }, size);
                renderer.render(scene, camera);
                strips[name].getContext('2d').drawImage(renderer.domElement, at * TILE.width, 0);
            }
        }
    }
    model.body.removeFromParent();
    disposeActorModel(model);
    return {
        captions,
        pictures: Object.values(strips).map((canvas) => canvas.toDataURL('image/jpeg', 0.92)),
    };
}
