// Runs in the browser for scripts/bodySheet.mjs: draws bodies close up and from all sides, standing and running.
import * as THREE from 'three/webgpu';
import { placeBody } from '/src/client/render/three/actorModels.ts';
import { createMoveScene, createMovingBody, isDeer, RUN } from './moveScene.mjs';

const TILE = { width: 400, height: 520 };
const STEP = 1 / 120;
/** Everything has settled by then. */
const SETTLE = 1.5;
/** How much fits in from top to bottom, and how high the middle is, in metres. Deer have their heads higher up. */
const PARTS = {
    whole: (isTall) => (isTall ? { tall: 3.8, middle: 1.6 } : { tall: 2.5, middle: 1.12 }),
    head: (isTall) => (isTall ? { tall: 1.1, middle: 2.6 } : { tall: 0.8, middle: 1.9 }),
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
    { name: 'face', part: 'head', steep: 5, around: 8 },
    { name: 'half turned', part: 'head', steep: 8, around: 48 },
    { name: 'profile', part: 'head', steep: 0, around: 90 },
    { name: 'nape', part: 'head', steep: 15, around: 150 },
    { name: 'feet', part: 'feet', steep: 22, around: 50 },
];

const renderer = new THREE.WebGPURenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(TILE.width, TILE.height);
renderer.shadowMap.enabled = true;
const { scene, look } = createMoveScene(3);
const camera = new THREE.PerspectiveCamera(24, TILE.width / TILE.height, 0.1, 100);

/** Returns a picture for each of the shots, with its name. */
export async function drawBody({ body, weapon, wears = [] }) {
    await renderer.init();
    const pictures = [];
    for (const { name, part, steep, around, isRunning } of SHOTS) {
        const { model, dispose } = createMovingBody(scene, body, weapon, undefined, wears);
        const position = { x: 0, y: 0 };
        for (let clock = 0; clock < SETTLE; clock += STEP) {
            if (isRunning) position.x += RUN * STEP;
            placeBody(model, position, 0, 0.5);
            model.sway?.(clock, STEP, 0, undefined, 1, { worn: 1, isChanged: false });
        }
        const view = { steep, around: Math.PI / 2 - THREE.MathUtils.degToRad(around) };
        // Some hold their head ahead of them.
        const head = model.anchors?.head?.getWorldPosition(new THREE.Vector3());
        const x = part === 'head' && head ? head.x : position.x;
        const size = PARTS[part](isDeer(body));
        // Some hold it higher than others, and hats go above it.
        if (part === 'head' && head) size.middle = head.y - 0.02;
        look(camera, view, { x, z: position.y }, size);
        renderer.render(scene, camera);
        pictures.push({ name, picture: renderer.domElement.toDataURL('image/jpeg', 0.93) });
        dispose();
    }
    return pictures;
}
