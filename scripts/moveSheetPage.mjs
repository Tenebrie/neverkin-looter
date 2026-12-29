// Runs in the browser for scripts/moveSheet.mjs: has one body do one move with one weapon, frame by
// frame as in the game, and draws some moments of it side by side. The game's own files come from
// movePageServer.mjs, so this shows what the renderer does right now.
import * as THREE from 'three/webgpu';
import { placeBody } from '/src/client/render/three/actorModels.ts';
import {
    createMoveScene,
    createMovingBody,
    findMonster,
    isDeer,
    RUN,
    VIEWS,
    VIEWS_BEHIND,
} from './moveScene.mjs';

/** Other commits may not have them yet. */
const heavyTurns = await import('/src/sim/heavyTurns.ts').catch(() => undefined);
/** Pixels of one moment. */
const TILE = { width: 230, height: 210 };
const STEP = 1 / 120;
/** How fast someone speeds up and slows down, in metres a second for every second. */
const QUICK = { up: 45, down: 80 };
/** Someone stands still for this long first, so that everything about them has settled. */
const SETTLE = 1.2;
/** Bodies with four legs need more room. */
const SIZES = {
    person: { tall: 2.8, middle: 1.12 },
    deer: { tall: 4.1, middle: 1.55 },
    legs: { tall: 1.7, middle: 0.62 },
    arms: { tall: 1.25, middle: 1.4 },
    armsOfDeer: { tall: 1.6, middle: 2.05 },
};
const findSize = (shows, isTall) => {
    if (shows === 'legs') return 'legs';
    if (shows === 'arms') return isTall ? 'armsOfDeer' : 'arms';
    return isTall ? 'deer' : 'person';
};
/** Where a monster faces in every frame that turns around once, or anyone else, who does it at once. */
function listTurn(monster) {
    const heavy = heavyTurns && monster && heavyTurns.getHeavyTurn(monster);
    const actor = { position: { x: 0, y: 0 }, facing: 0 };
    return Array.from({ length: 4 / STEP }, (_, index) => {
        // The game goes by ticks, of which each is two frames here.
        if (heavy && index % 2 === 0) heavyTurns.turnHeavily(actor, { x: -5, y: 0.01 }, heavy);
        return heavy ? actor.facing : Math.PI;
    });
}
/** Someone who spins around faces the other way again after this long, in seconds. */
const SPIN = 0.35;

const renderer = new THREE.WebGPURenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(TILE.width, TILE.height);
renderer.shadowMap.enabled = true;
const { scene, look } = createMoveScene(3);
const camera = new THREE.PerspectiveCamera(24, TILE.width / TILE.height, 0.1, 100);

/**
 * Draws a strip for each view, as pictures, with what is under each moment. `parts` are done one after
 * the other: a move from `from` to `to`, both between -1 and 1, or running or standing for some
 * `seconds`. Moments are taken from the last part, at the given `progress` of a move, or evenly over
 * the time around the start of it if `isTransition`.
 */
export async function drawMove({
    body,
    weapon,
    offWeapon,
    wears,
    parts,
    moments,
    lasts,
    isTransition,
    shows,
    isBehind,
}) {
    const views = isBehind ? VIEWS_BEHIND : VIEWS;
    await renderer.init();
    const monster = findMonster(body);
    const tall = (monster?.model.height ?? 0) * 1.6 + 0.4;
    const size = monster
        ? shows === 'legs'
            ? { tall: tall * 0.45, middle: tall * 0.14 }
            : { tall, middle: tall * 0.36 }
        : SIZES[findSize(shows, isDeer(body))];
    // Monsters run as fast as they do in the game.
    const run = monster?.moveSpeed ?? RUN;
    const { model, dispose } = createMovingBody(scene, body, weapon, offWeapon, wears);

    const turns = listTurn(monster);
    const getFacing = ({ isTurning }, index) => {
        if (isTurning === 'once') return turns[index];
        return isTurning ? Math.PI * ((Math.floor((index * STEP) / SPIN) + 1) % 2) : 0;
    };
    const frames = [{ seconds: SETTLE }, ...parts].flatMap((part, index) => {
        const isLast = index === parts.length;
        if (!part.move)
            return Array.from({ length: Math.round(part.seconds / STEP) }, (_, index) => ({
                facing: getFacing(part, index),
                speed:
                    index * STEP < (part.stopsAt ?? Infinity)
                        ? (part.speed ?? (part.isRunning ? run : 0))
                        : 0,
                way: part.isAhead ? getFacing(part, index) : part.way,
                isLast,
            }));
        const made = [];
        let progress = part.from ?? (lasts.windup > 0 ? -1 : 0);
        while (progress < (part.to ?? 1)) {
            made.push({
                pose: { name: part.move, left: part.left, progress },
                speed: part.isRunning ? run : 0,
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
                isLast &&
                pose &&
                pose.progress >
                    moment - STEP / (moment > 0 ? lasts.recovery : lasts.windup || STEP) / 2,
        );
        return isPast.includes(true) ? isPast.indexOf(true) : frames.length - 1;
    });

    const strips = Object.fromEntries(
        Object.keys(views).map((name) => {
            const canvas = document.createElement('canvas');
            canvas.width = TILE.width * moments.length;
            canvas.height = TILE.height;
            return [name, canvas];
        }),
    );
    const captions = [];
    const position = { x: 0, y: 0 };
    let going = 0;
    let heading = 0;
    let clock = 0;
    for (const [index, { pose, speed, way, facing = 0 }] of all.entries()) {
        clock += STEP;
        const change = speed > going ? QUICK.up * STEP : QUICK.down * STEP;
        going += Math.max(-change, Math.min(change, speed - going));
        heading = way ?? heading;
        position.x += Math.cos(heading) * going * STEP;
        position.y += Math.sin(heading) * going * STEP;
        const given = pose && { ...pose, lasts };
        placeBody(model, position, facing, 0.5, given);
        model.sway?.(clock, STEP, 0, given, 1, 1);
        // Bodies on bones are only drawn as they are now once for each frame of the browser.
        if (wanted.includes(index)) await new Promise(requestAnimationFrame);
        for (const [at, frame] of wanted.entries()) {
            if (frame !== index) continue;
            captions[at] = pose ? pose.progress.toFixed(2) : speed > 0 ? 'running' : 'rest';
            for (const [name, view] of Object.entries(views)) {
                look(camera, view, { x: position.x, z: position.y }, size);
                renderer.render(scene, camera);
                strips[name].getContext('2d').drawImage(renderer.domElement, at * TILE.width, 0);
            }
        }
    }
    dispose();
    return {
        captions,
        pictures: Object.values(strips).map((canvas) => canvas.toDataURL('image/jpeg', 0.92)),
    };
}
