// Runs in the browser for scripts/bodySheet.mjs: draws bodies close up and from all sides, standing, running, rolling,
// striking and riding.
import * as THREE from 'three/webgpu';
import { placeBody } from '/src/client/render/three/actorModels.ts';
import { SADDLE_SEAT } from '/src/client/render/three/garments/beastGarments.ts';
import { createMoveScene, createMovingBody, isDeer, RUN } from './moveScene.mjs';

const TILE = { width: 400, height: 520 };
const STEP = 1 / 120;
/** Everything has settled by then. */
const SETTLE = 1.5;
/** How much fits in from top to bottom, and how high the middle is, in metres. Deer have their heads higher up. */
const PARTS = {
    whole: (isTall) => (isTall ? { tall: 3.8, middle: 1.6 } : { tall: 2.5, middle: 1.12 }),
    rider: () => ({ tall: 3.6, middle: 1.75 }),
    outline: (isTall) => (isTall ? { tall: 4.2, middle: 1.75 } : { tall: 2.9, middle: 1.28 }),
    head: (isTall) => (isTall ? { tall: 1.1, middle: 2.6 } : { tall: 0.8, middle: 1.9 }),
    chest: (isTall) => (isTall ? { tall: 1.2, middle: 2.1 } : { tall: 1, middle: 1.55 }),
    skirt: () => ({ tall: 1.25, middle: 0.75 }),
    feet: () => ({ tall: 1, middle: 0.35 }),
};
/** From where: degrees from above, and around from straight ahead. */
const SHOTS = [
    { name: 'whole', part: 'whole', steep: 10, around: 35 },
    { name: 'side', part: 'whole', steep: 5, around: 90 },
    { name: 'back', part: 'whole', steep: 15, around: 205 },
    { name: 'from the game', part: 'whole', steep: 57, around: 40 },
    { name: 'running', part: 'whole', steep: 5, around: 80, isRunning: true },
    { name: 'running away', part: 'whole', steep: 20, around: 150, isRunning: true },
    { name: 'striking', part: 'whole', steep: 8, around: 60, strikes: 'lunge' },
    { name: 'rolling', part: 'whole', steep: 8, around: 80, rolls: 0.3 },
    { name: 'riding', part: 'rider', steep: 8, around: 70, isRiding: true },
    { name: 'riding from the game', part: 'rider', steep: 57, around: 40, isRiding: true },
    { name: 'face', part: 'head', steep: 5, around: 8 },
    { name: 'half turned', part: 'head', steep: 8, around: 48 },
    { name: 'face from the game', part: 'head', steep: 57, around: 20 },
    { name: 'profile', part: 'head', steep: 0, around: 90 },
    { name: 'nape', part: 'head', steep: 15, around: 150 },
    { name: 'shoulders', part: 'chest', steep: 12, around: 25 },
    { name: 'shoulders from behind', part: 'chest', steep: 25, around: 140 },
    { name: 'skirt', part: 'skirt', steep: 12, around: 50 },
    { name: 'skirt from behind', part: 'skirt', steep: 25, around: 215 },
    { name: 'skirt in a run', part: 'skirt', steep: 12, around: 60, isRunning: true },
    { name: 'feet', part: 'feet', steep: 22, around: 50 },
    { name: 'black front', part: 'outline', steep: 5, around: 10, isBlack: true },
    { name: 'black side', part: 'outline', steep: 5, around: 90, isBlack: true },
    { name: 'black from the game', part: 'outline', steep: 57, around: 40, isBlack: true },
];
/** A moment right after a blow has landed, and how many seconds it takes to get there and back. */
const STRIKE = { progress: 0.15, lasts: { windup: 0.38, recovery: 0.36 } };
/** How long a dodge roll takes, in seconds. */
const ROLL_LASTS = 0.35;
/** For shots in which only the outline can be seen. */
const BLACK = new THREE.MeshBasicNodeMaterial({ color: 0x000000, side: THREE.DoubleSide });
const LIGHT = new THREE.Color(0xe8e6df);

const renderer = new THREE.WebGPURenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(TILE.width, TILE.height);
renderer.shadowMap.enabled = true;
const { scene, look } = createMoveScene(3);
const camera = new THREE.PerspectiveCamera(24, TILE.width / TILE.height, 0.1, 100);

/** Draws the scene, or nothing but a body in it, solid black. */
function draw(body, isBlack) {
    const { background } = scene;
    const others = scene.children.filter((one) => one !== body && one.visible);
    if (isBlack) {
        Object.assign(scene, { background: LIGHT, overrideMaterial: BLACK });
        for (const one of others) one.visible = false;
    }
    renderer.render(scene, camera);
    Object.assign(scene, { background, overrideMaterial: null });
    for (const one of others) one.visible = true;
}

/** Where one sits on someone's back, as in threeRenderer.ts. */
function findSeat({ anchors }) {
    anchors.back.updateWorldMatrix(true, false);
    const at = anchors.back.localToWorld(new THREE.Vector3(...SADDLE_SEAT));
    const { x, y, z } = new THREE.Vector3(1, 0, 0).transformDirection(anchors.back.matrixWorld);
    return { at, turn: Math.atan2(-z, x), pitch: Math.asin(y) };
}

/** Returns a picture for each of the shots, with its name. */
export async function drawBody({ body, weapon, wears = [], only }) {
    await renderer.init();
    const pictures = [];
    for (const shot of SHOTS.filter(({ name }) => !only || only.includes(name))) {
        const { name, part, steep, around, isRunning, isBlack, strikes, rolls, isRiding } = shot;
        const { model, dispose } = createMovingBody(scene, body, weapon, undefined, wears);
        // Deer don't ride.
        const mount = isRiding && !isDeer(body) ? createMovingBody(scene, 'dryad') : undefined;
        const position = { x: 0, y: 0 };
        for (let clock = 0; clock < SETTLE; clock += STEP) {
            if (isRunning) position.x += RUN * STEP;
            // A dodge roll goes twice as fast as a run.
            const rolled = rolls && rolls - (SETTLE - clock) / ROLL_LASTS;
            const roll = rolled > 0 ? { name: 'roll', progress: rolled } : undefined;
            if (roll) position.x += RUN * 2 * STEP;
            placeBody(model, position, 0, 0.5, roll);
            if (mount) {
                placeBody(mount.model, position, 0, 0.5);
                mount.model.sway?.(clock, STEP, 0, undefined, 1, { worn: 1, isChanged: false });
                model.sit?.(findSeat(mount.model));
            }
            const { windup, recovery } = STRIKE.lasts;
            const left = clock - (SETTLE - STRIKE.progress * recovery);
            const progress = left / (left < 0 ? windup : recovery);
            const isStriking = strikes && progress >= -1;
            const pose = isStriking ? { name: strikes, progress, lasts: STRIKE.lasts } : roll;
            model.sway?.(clock, STEP, 0, pose, 1, { worn: 1, isChanged: false });
        }
        const view = { steep, around: Math.PI / 2 - THREE.MathUtils.degToRad(around) };
        // Some hold their head ahead of them.
        const head = model.anchors?.head?.getWorldPosition(new THREE.Vector3());
        const isHead = part === 'head' && head;
        const at = isHead ? { x: head.x, z: head.z } : { x: position.x, z: position.y };
        const size = PARTS[part](isDeer(body));
        // Some hold it higher than others, and hats go above it.
        if (isHead) size.middle = head.y - 0.02;
        look(camera, view, at, size);
        draw(model.body, isBlack);
        pictures.push({ name, picture: renderer.domElement.toDataURL('image/jpeg', 0.93) });
        dispose();
        mount?.dispose();
    }
    return pictures;
}
