// Runs in the browser for scripts/moveStage.mjs: every move, over and over, on one body of each kind next
// to one another.
import * as THREE from 'three/webgpu';
import { createReportBox } from '/src/client/reportBox.ts';
import { placeBody } from '/src/client/render/three/actorModels.ts';
import { allMoves, getClip } from '/src/client/render/three/moves/allMoves.ts';
import { moveTimes } from '/src/client/render/three/moves/moveTimes.ts';
import { weaponModels } from '/src/client/render/three/weaponShapes.ts';
import { MOVES } from '/src/sim/vfx.ts';
import { createMoveScene, createMovingBody, isDeer, RUN, VIEWS } from './moveScene.mjs';

const KINDS = { melee: 'Melee', ranged: 'Ranged', free: 'Without the weapon' };
const ALL = Object.entries(MOVES).flatMap(([kind, names]) => names.map((name) => ({ kind, name })));
/** Those next to each other, and how far apart they stand, in metres. */
const CASTS = {
    women: ['witch', 'dancer', 'dryad'],
    men: ['witchMan', 'dancerMan', 'dryadMan'],
};
const APART = 2.7;
const EVERYONE = 'everyone';
/** How much fits in from top to bottom, in metres, and how high the middle is. */
const FRAMES = {
    all: { tall: 5.6, middle: 1.1 },
    person: { tall: 4, middle: 1.15 },
    deer: { tall: 4.6, middle: 1.5 },
};
/** How quickly the camera goes to someone else, per second. */
const CAMERA_PACE = 7;
/** The pause after a move, if there is one, in seconds. */
const PAUSE = 0.9;
/** How long a frame is when stepping through them, in seconds of the move, whatever the screen and speed. */
const FRAME = 1 / 60;
/** How long they stand still before a move is done again to get to a frame, so that it starts afresh. */
const SETTLE = 0.9;
/** The parts of a move, how long each can take at most on its slider, and what they are for. */
const PARTS = [
    ['raise', 'Raise', 1],
    ['hold', 'Hold', 1],
    ['strike', 'Strike', 0.5],
    ['recover', 'Recover', 3],
];
/** The times in the code, and what was tried instead, which the server keeps. */
const written = structuredClone(moveTimes);
const tried = await fetch('/times').then((response) => (response.ok ? response.json() : {}));
// The moves themselves look there, so what is tried takes the place of what is written.
for (const [move, times] of Object.entries(tried)) moveTimes[move] = times;
const keepTried = async () => {
    const response = await fetch('/times', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(tried),
    }).catch(() => undefined);
    const problem = document.querySelector('.problem');
    if (problem) problem.hidden = response?.ok === true;
};
/** How often a move is done before the next one, while flipping through all of them. */
const ROUNDS = 3;
/** How far a drag turns them, in radians a pixel, and how steeply they can be looked at, in degrees. */
const TURN = 0.008;
const TILT = { perPixel: 0.35, from: 2, to: 88 };
/** In the pictures, someone runs on the spot, so the floor goes around under them after this far. */
const FLOOR = 0.5;

document.head.insertAdjacentHTML(
    'beforeend',
    `<style>
    body { margin: 0; overflow: hidden; background: #2b3440; color: #e6e9ee; font: 14px system-ui, sans-serif; }
    canvas { position: fixed; inset: 0; cursor: grab; touch-action: none; }
    canvas:active { cursor: grabbing; }
    nav { position: fixed; inset: 0 auto 0 0; width: 210px; overflow-y: auto; padding: 14px; box-sizing: border-box;
        background: rgb(16 20 26 / 82%); }
    nav h2 { margin: 14px 0 4px; font-size: 12px; font-weight: 600; color: #93a0ad; }
    nav h2:first-child { margin-top: 0; }
    button { font: inherit; color: inherit; background: none; border: 0; border-radius: 5px; padding: 4px 9px; cursor: pointer; }
    nav button { display: block; width: 100%; text-align: left; }
    button:hover { background: rgb(255 255 255 / 9%); }
    button[aria-pressed='true'] { background: #2f6f5b; }
    button:focus-visible { outline: 2px solid #9dffbe; }
    main { position: fixed; left: 210px; right: 0; bottom: 0; padding: 12px 18px; background: rgb(16 20 26 / 82%); }
    main div { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 2px; margin: 3px 26px 3px 0; }
    main div:nth-child(2) { display: flex; }
    main div > span { margin-right: 6px; color: #93a0ad; }
    main p { margin: 8px 0 0; color: #93a0ad; }
    .times { display: grid !important; grid-template-columns: repeat(4, minmax(120px, 230px)) auto; gap: 4px 22px !important;
        margin-bottom: 8px !important; }
    .times label { display: grid; grid-template-columns: 1fr auto; font-variant-numeric: tabular-nums; }
    .times input { grid-column: 1 / -1; width: 100%; margin: 2px 0 0; accent-color: #5fc7a0; }
    .times .sum { align-self: center; color: #93a0ad; font-variant-numeric: tabular-nums; white-space: nowrap; }
    #report { position: fixed; right: 20px; top: 16px; width: 360px; padding: 14px 16px; box-sizing: border-box;
        border-radius: 8px; background: rgb(16 20 26 / 94%); }
    #report[hidden], #said[hidden] { display: none; }
    #report .title { margin-bottom: 8px; font-weight: 600; }
    #report input { width: 100%; box-sizing: border-box; padding: 8px 10px; border: 1px solid #5a6672; border-radius: 5px;
        background: #10141a; color: #fff; font: inherit; }
    #report .keys, #report .mentioned { margin-top: 8px; color: #93a0ad; }
    #report .mentioned { color: #ffb38a; }
    #said { position: fixed; right: 20px; top: 16px; margin: 0; padding: 8px 12px; border-radius: 6px; background: rgb(16 20 26 / 88%); }
    .problem { color: #ffb38a !important; }
    h1 { position: fixed; left: 236px; top: 16px; margin: 0; font-size: 24px; font-weight: 600; }
    #frame { position: fixed; left: 236px; top: 48px; margin: 0; color: #c3ccd6; font-variant-numeric: tabular-nums; }
    </style>`,
);
document.body.innerHTML = `<h1></h1><p id="frame"></p><nav></nav><main></main>`;
const [title, nav, options] = ['h1', 'nav', 'main'].map((name) => document.querySelector(name));

/** What is chosen. The address keeps it, so that a reload after a change comes back to it. */
const chosen = {
    ...{ move: 'slash', main: 'sword', off: 'none', cast: 'women', view: 'game', center: EVERYONE },
    ...{ speed: '1', rhythm: 'pause', legs: 'stand', flip: 'stay' },
    ...Object.fromEntries(new URLSearchParams(location.hash.slice(1))),
};
if (!ALL.some(({ name }) => name === chosen.move)) chosen.move = 'slash';

const kindOf = (move) => ALL.find(({ name }) => name === move)?.kind;
const weaponNames = ['none', ...Object.keys(weaponModels)];
const gripOf = (weapon) => (weapon === 'none' ? 'fist' : weaponModels[weapon].grip);
/** Whether someone can do this with it. Bare hands do melee. */
const fits = (move, weapon) => getClip(move, gripOf(weapon)) !== undefined;
const isTwoHanded = (weapon) => ['pole', 'staff', 'deck', 'longGun'].includes(gripOf(weapon));

const rows = [
    ['main', 'Weapon', () => weaponNames.filter((weapon) => fits(chosen.move, weapon))],
    [
        'off',
        'Left hand',
        () => (isTwoHanded(chosen.main) ? ['none'] : ['none', 'sword', 'handgun']),
    ],
    ['speed', 'Speed', () => ['0.15', '0.5', '1', '1.5', '2.5']],
    ['rhythm', 'Again', () => ['pause', 'at once']],
    ['legs', 'Legs', () => ['stand', 'run']],
    ['view', 'Seen', () => ['game', 'side', 'front']],
    ['center', 'Center on', () => [EVERYONE, ...CASTS[chosen.cast]]],
    ['cast', 'Bodies', () => Object.keys(CASTS)],
    ['flip', 'Moves', () => ['stay', 'flip through']],
];

const renderer = new THREE.WebGPURenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true;
await renderer.init();
document.body.prepend(renderer.domElement);
const { scene, look } = createMoveScene(6);
const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 200);
const resize = () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    // The middle of what the panels leave free.
    const [left, below] = [210, options.offsetHeight];
    camera.setViewOffset(
        ...[window.innerWidth, window.innerHeight, -left / 2, below / 2],
        ...[window.innerWidth, window.innerHeight],
    );
};
window.addEventListener('resize', resize);

/** Where they are seen from: one of the views, turned by dragging. */
let view = { ...VIEWS[chosen.view] };
renderer.domElement.addEventListener('pointerdown', ({ pointerId }) =>
    renderer.domElement.setPointerCapture(pointerId),
);
renderer.domElement.addEventListener('pointermove', ({ buttons, movementX, movementY }) => {
    if (buttons === 0) return;
    const steep = view.steep + movementY * TILT.perPixel;
    view = {
        around: view.around - movementX * TURN,
        steep: Math.min(TILT.to, Math.max(TILT.from, steep)),
    };
    if (isPaused) replay();
});

let bodies = [];
let dressed = '';
let sinceStart = 0;
let rounds = 0;
let clock = 0;
let isPaused = false;

function dress() {
    const key = [chosen.cast, chosen.main, chosen.off].join(' ');
    if (key === dressed) return;
    dressed = key;
    for (const { dispose } of bodies) dispose();
    const [main, off] = [chosen.main, chosen.off].map((one) => (one === 'none' ? undefined : one));
    bodies = CASTS[chosen.cast].map((name) => createMovingBody(scene, name, main, off));
}

function createButton(host, text, isOn, act) {
    const button = document.createElement('button');
    button.textContent = text;
    button.setAttribute('aria-pressed', isOn);
    button.addEventListener('click', () => {
        act();
        // So that the arrow keys go on working.
        button.blur();
    });
    host.append(button);
    return button;
}

/** Sliders for how long each part of the move takes. */
function createTimes() {
    const host = document.createElement('div');
    host.className = 'times';
    const { move } = chosen;
    const sum = document.createElement('span');
    sum.className = 'sum';
    const describe = () => {
        const { raise, hold, strike, recover } = moveTimes[move];
        const whole = raise + hold + strike + recover;
        const isTried = move in tried;
        sum.textContent = `${whole.toFixed(2)} s, ${(1 / whole).toFixed(1)} a second`;
        if (!isTried) return;
        const back = createButton(sum, 'Undo mine', false, () => {
            delete tried[move];
            moveTimes[move] = written[move];
            void keepTried();
            choose({});
        });
        back.title = 'Back to the times in the code';
    };
    for (const [part, label, most] of PARTS) {
        const row = document.createElement('label');
        const value = document.createElement('span');
        const slider = Object.assign(document.createElement('input'), {
            ...{ type: 'range', min: 0, max: most, step: 0.01, value: moveTimes[move][part] },
        });
        const show = () => (value.textContent = `${moveTimes[move][part].toFixed(2)} s`);
        slider.addEventListener('input', () => {
            const { progress } = getTiming();
            tried[move] = { ...moveTimes[move], [part]: Number(slider.value) };
            moveTimes[move] = tried[move];
            show();
            describe();
            if (isPaused) replay(progress);
        });
        // Once it is let go, so that the arrow keys go on working as well.
        slider.addEventListener('change', () => {
            slider.blur();
            void keepTried();
        });
        show();
        row.append(label, value, slider);
        host.append(row);
    }
    describe();
    host.append(sum);
    return host;
}

/** Who stays where they are while the others go around them, by their place in the row. */
const getCenter = () => Math.max(0, CASTS[chosen.cast].indexOf(chosen.center));
const getPivot = () => (chosen.center === EVERYONE ? 1 : getCenter());
/** Where that one stands. */
const middle = { x: 0, y: 0 };
/** Where someone in the row stands, seen from the one in the middle. */
const getPlace = (index) => {
    const aside = (index - getPivot()) * APART;
    return {
        x: middle.x + Math.cos(view.around) * aside,
        y: middle.y - Math.sin(view.around) * aside,
    };
};

function choose(change) {
    if (change.center) {
        // Nobody has to move for it, only the camera does.
        const names = CASTS[chosen.cast];
        Object.assign(
            middle,
            getPlace(change.center === EVERYONE ? 1 : names.indexOf(change.center)),
        );
    }
    // Whoever stands in the same place.
    if (change.cast && chosen.center !== EVERYONE)
        change = { ...change, center: CASTS[change.cast][getCenter()] };
    Object.assign(chosen, change);
    for (const [name, , list] of rows) if (!list().includes(chosen[name])) chosen[name] = list()[0];
    // Rather the first real weapon than bare hands, when the last one can't do this move.
    if (change.move && chosen.main === 'none' && kindOf(change.move) !== 'free')
        chosen.main = rows[0][2]().find((weapon) => weapon !== 'none') ?? 'none';
    if (change.view) view = { ...VIEWS[change.view] };
    if (change.move || change.rhythm) [sinceStart, rounds] = [0, 0];
    history.replaceState(null, '', `#${new URLSearchParams(chosen)}`);
    title.textContent = chosen.move;
    nav.replaceChildren();
    for (const [kind, label] of Object.entries(KINDS)) {
        const heading = document.createElement('h2');
        heading.textContent = label;
        nav.append(heading);
        for (const name of MOVES[kind]) {
            const isOn = name === chosen.move;
            const button = createButton(nav, name, isOn, () => choose({ move: name }));
            if (isOn) queueMicrotask(() => button.scrollIntoView({ block: 'nearest' }));
        }
    }
    options.replaceChildren(createTimes());
    const time = document.createElement('div');
    time.innerHTML = '<span>Time</span>';
    createButton(time, 'Pause', isPaused, () => pause(!isPaused));
    createButton(time, '< a frame', false, () => stepFrame(-1)).title = 'A frame back';
    createButton(time, 'a frame >', false, () => stepFrame(1)).title = 'A frame on';
    options.append(time);
    for (const [name, label, list] of rows) {
        const row = document.createElement('div');
        row.innerHTML = `<span>${label}</span>`;
        for (const one of list())
            createButton(row, one, one === chosen[name], () => choose({ [name]: one }));
        options.append(row);
    }
    options.insertAdjacentHTML(
        'beforeend',
        '<p>Drag to turn them &nbsp; ↑ ↓ moves &nbsp; ← → weapons &nbsp; Space pause &nbsp; &lt; &gt; frame by frame &nbsp; S slow motion &nbsp; C center on the next &nbsp; F8 report what you see</p><p class="problem" hidden>Your times aren’t kept: is moves:show still running?</p>',
    );
    dress();
    resize();
    if (isPaused && !('center' in change || 'view' in change)) replay(getTiming().progress);
}

/** The next one in a list, around its end. */
const step = (list, from, by) => list[(list.indexOf(from) + by + list.length) % list.length];
const flip = (by) =>
    choose({
        move: step(
            ALL.map(({ name }) => name),
            chosen.move,
            by,
        ),
    });
const KEYS = {
    ArrowUp: () => flip(-1),
    ArrowDown: () => flip(1),
    ArrowLeft: () => choose({ main: step(rows[0][2](), chosen.main, -1) }),
    ArrowRight: () => choose({ main: step(rows[0][2](), chosen.main, 1) }),
    Space: () => pause(!isPaused),
    KeyS: () => choose({ speed: chosen.speed === '0.15' ? '1' : '0.15' }),
    KeyC: () =>
        choose({ center: step(rows.find(([name]) => name === 'center')[2](), chosen.center, 1) }),
    F8: () => report(),
};

const STEPS = {
    ...{ '<': () => stepFrame(-1), ',': () => stepFrame(-1) },
    ...{ '>': () => stepFrame(1), '.': () => stepFrame(1) },
};

const said = document.createElement('p');
said.id = 'said';
said.setAttribute('role', 'status');
said.hidden = true;
document.body.append(said);
let hideSaid;
const say = (text) => {
    said.textContent = text;
    said.hidden = false;
    clearTimeout(hideSaid);
    hideSaid = setTimeout(() => (said.hidden = true), 6000);
};

/** What is seen now, for a report. The time stands still while someone writes one. */
let moment;
const reportBox = createReportBox(document.body, () => {});
const takeMoment = () => {
    // Drawn anew, as browsers clear the picture once it is on screen.
    renderer.render(scene, camera);
    return {
        image: renderer.domElement.toDataURL('image/jpeg', 0.92),
        moment: {
            ...{ url: location.href, chosen: { ...chosen }, view: { ...view } },
            ...{ times: moveTimes[chosen.move], ...moment, isTried: chosen.move in tried },
            ...{ window: `${innerWidth}x${innerHeight}`, browser: navigator.userAgent },
        },
    };
};
function report(taken = takeMoment(), typed) {
    if (reportBox.isOpen) return;
    reportBox.open(async (note) => {
        try {
            const response = await fetch('/report', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ note, ...taken }),
            });
            if (!response.ok) throw new Error(`the server says ${response.status}`);
            say(`Report saved: ${(await response.json()).name}`);
        } catch (error) {
            // With what was typed, to try again.
            report(taken, note);
            reportBox.mention(`The report was not saved: ${error.message}`);
        }
    }, typed);
}
window.addEventListener('keydown', (event) => {
    // By what the key says, as < and > are elsewhere on every keyboard.
    const act = KEYS[event.code] ?? STEPS[event.key];
    if (
        !act ||
        (event.repeat && ['F8', 'Space'].includes(event.code)) ||
        event.metaKey ||
        event.ctrlKey
    )
        return;
    event.preventDefault();
    act();
});

/** How far the move is, and how long its parts take. Slow motion slows everything down, attack speed only it. */
function getTiming() {
    const speed = Math.max(1, Number(chosen.speed));
    const times = moveTimes[chosen.move];
    const lasts = {
        windup: Math.max(0.01, times.raise + times.hold + times.strike) / speed,
        recovery: Math.max(0.01, times.recover) / speed,
    };
    const whole = lasts.windup + lasts.recovery;
    const progress =
        sinceStart < lasts.windup
            ? sinceStart / lasts.windup - 1
            : (sinceStart - lasts.windup) / lasts.recovery;
    return { lasts, whole, progress };
}
const getRoundLength = () => getTiming().whole + (chosen.rhythm === 'pause' ? PAUSE : 0);

/** How far they have run, and by how much they are put back: by whole lines of the floor, with the camera. */
function getRun() {
    const along = chosen.legs === 'run' ? clock * RUN : 0;
    return along - Math.floor(along / FLOOR / 40) * FLOOR * 40;
}

/** Moves everyone on by some seconds, in a row across the screen, wherever it is seen from. */
function moveOn(passed, isMoving = true) {
    clock += passed;
    const { progress, lasts } = getTiming();
    const pose = isMoving && progress < 1 ? { name: chosen.move, progress, lasts } : undefined;
    const run = getRun();
    bodies.forEach(({ model }, index) => {
        const { x, y } = getPlace(index);
        placeBody(model, { x: run + x, y }, 0, 0.5, pose);
        model.sway?.(clock, passed, 0, pose, 1, 1);
    });
}

/** How many moves follow one another before the first comes again. */
function countChain() {
    const names = [];
    for (let name = chosen.move; name && !names.includes(name); name = allMoves[name].then)
        names.push(name);
    return names.length;
}

/**
 * Does the move again up to where `progress` is, or to `sinceStart` without it. Cloth and hair swing by
 * themselves, so there is no other way back to a frame.
 */
function replay(progress) {
    if (progress !== undefined) {
        const { lasts } = getTiming();
        sinceStart =
            progress < 0 ? (progress + 1) * lasts.windup : lasts.windup + progress * lasts.recovery;
    }
    const until = sinceStart;
    // One right after another depends on those before it.
    const chain = countChain();
    const earlier = chosen.rhythm === 'pause' || rounds === 0 ? 0 : chain + (rounds % chain);
    const each = Math.round(getRoundLength() / FRAME);
    const last = Math.round(until / FRAME);
    const settling = Math.round(SETTLE / FRAME);
    clock = Math.max(0, clock - (settling + earlier * each + last) * FRAME);
    sinceStart = 0;
    for (let frame = 0; frame < settling; frame++) moveOn(FRAME, false);
    for (let round = 0; round < earlier; round++)
        for (let frame = 0; frame < each; frame++) {
            sinceStart = frame * FRAME;
            moveOn(FRAME);
        }
    for (let frame = 0; frame <= last; frame++) {
        sinceStart = Math.min(until, frame * FRAME);
        moveOn(FRAME);
    }
    sinceStart = until;
}

function pause(on) {
    isPaused = on;
    choose({});
}

/** One frame on or back, from one round into the next as well. */
function stepFrame(by) {
    if (!isPaused) pause(true);
    const frames = Math.round(getRoundLength() / FRAME);
    let frame = Math.round(sinceStart / FRAME) + by;
    if (frame < 0) {
        frame += frames;
        rounds = Math.max(0, rounds - 1);
    } else if (frame >= frames) {
        frame -= frames;
        rounds++;
    }
    sinceStart = frame * FRAME;
    if (by > 0) moveOn(FRAME);
    else replay();
}

const frameText = document.querySelector('#frame');
choose({});
let before = performance.now();
/** Where the camera looks, and how much it sees. It follows what is chosen. */
const seen = { x: 0, y: 0, ...FRAMES.all };
renderer.setAnimationLoop((now) => {
    const real = Math.min(0.05, (now - before) / 1000);
    before = now;
    if (reportBox.isOpen) return;
    const pace = Math.min(1, Number(chosen.speed));
    if (!isPaused) {
        sinceStart += real * pace;
        if (sinceStart >= getRoundLength()) {
            sinceStart = 0;
            rounds++;
            if (chosen.flip === 'flip through' && rounds >= ROUNDS) flip(1);
        }
        moveOn(real * pace);
    }
    const { lasts, whole, progress } = getTiming();
    const frame = Math.round(sinceStart / FRAME);
    moment = { progress, seconds: sinceStart, frame, isPaused, rounds, lasts, pace, clock };
    const part = progress < 0 ? 'before the hit' : progress < 1 ? 'after the hit' : 'at rest';
    frameText.textContent = isPaused
        ? `Paused at frame ${frame} of ${Math.round(whole / FRAME)}, ${sinceStart.toFixed(2)} s, ${part}`
        : '';
    const wantedFrame =
        chosen.center === EVERYONE
            ? FRAMES.all
            : isDeer(chosen.center)
              ? FRAMES.deer
              : FRAMES.person;
    const closer = 1 - Math.exp(-CAMERA_PACE * real);
    for (const [name, wanted] of Object.entries({ ...middle, ...wantedFrame }))
        seen[name] += (wanted - seen[name]) * closer;
    look(camera, view, { x: getRun() + seen.x, z: seen.y }, seen);
    renderer.render(scene, camera);
});
