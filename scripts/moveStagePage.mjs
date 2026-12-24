// Runs in the browser for scripts/moveStage.mjs: every move, over and over, on one body of each kind next
// to one another.
import * as THREE from 'three/webgpu';
import { createReportBox } from '/src/client/reportBox.ts';
import { placeBody } from '/src/client/render/three/actorModels.ts';
import { getClip } from '/src/client/render/three/moves/allMoves.ts';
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
    </style>`,
);
document.body.innerHTML = `<h1></h1><nav></nav><main></main>`;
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
const isTwoHanded = (weapon) => ['pole', 'staff', 'deck'].includes(gripOf(weapon));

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
    ['view', 'Seen', () => ['game', 'side']],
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
});

let bodies = [];
let dressed = '';
let sinceStart = 0;
let rounds = 0;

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
            tried[move] = { ...moveTimes[move], [part]: Number(slider.value) };
            moveTimes[move] = tried[move];
            show();
            describe();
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
    for (const [name, label, list] of rows) {
        const row = document.createElement('div');
        row.innerHTML = `<span>${label}</span>`;
        for (const one of list())
            createButton(row, one, one === chosen[name], () => choose({ [name]: one }));
        options.append(row);
    }
    options.insertAdjacentHTML(
        'beforeend',
        '<p>Drag to turn them &nbsp; ↑ ↓ moves &nbsp; ← → weapons &nbsp; Space slow motion &nbsp; C center on the next &nbsp; F8 report what you see</p><p class="problem" hidden>Your times aren’t kept: is moves:show still running?</p>',
    );
    dress();
    resize();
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
    Space: () => choose({ speed: chosen.speed === '0.15' ? '1' : '0.15' }),
    KeyC: () =>
        choose({ center: step(rows.find(([name]) => name === 'center')[2](), chosen.center, 1) }),
    F8: () => report(),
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
    const act = KEYS[event.code];
    if (!act || (event.repeat && event.code === 'F8') || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    act();
});

choose({});
let clock = 0;
let before = performance.now();
/** Where the camera looks, and how much it sees. It follows what is chosen. */
const seen = { x: 0, y: 0, ...FRAMES.all };
renderer.setAnimationLoop((now) => {
    const real = Math.min(0.05, (now - before) / 1000);
    before = now;
    if (reportBox.isOpen) return;
    // Slow motion slows everything down, and attack speed only the move.
    const isSlow = Number(chosen.speed) < 1;
    const pace = isSlow ? Number(chosen.speed) : 1;
    const speed = isSlow ? 1 : Number(chosen.speed);
    const passed = real * pace;
    clock += passed;
    sinceStart += passed;
    const times = moveTimes[chosen.move];
    const lasts = {
        windup: Math.max(0.01, times.raise + times.hold + times.strike) / speed,
        recovery: Math.max(0.01, times.recover) / speed,
    };
    const whole = lasts.windup + lasts.recovery;
    if (sinceStart >= whole + (chosen.rhythm === 'pause' ? PAUSE : 0)) {
        sinceStart = 0;
        rounds++;
        if (chosen.flip === 'flip through' && rounds >= ROUNDS) flip(1);
    }
    const progress =
        sinceStart < lasts.windup
            ? sinceStart / lasts.windup - 1
            : (sinceStart - lasts.windup) / lasts.recovery;
    const pose = progress < 1 ? { name: chosen.move, progress, lasts } : undefined;
    const isRunning = chosen.legs === 'run';
    // They run along the lines of the floor, and are put back by whole ones, with the camera.
    const along = isRunning ? clock * RUN : 0;
    const shift = Math.floor(along / FLOOR / 40) * FLOOR * 40;
    moment = { progress, seconds: sinceStart, rounds, lasts, pace, clock };
    // In a row across the screen, wherever it is seen from.
    bodies.forEach(({ model }, index) => {
        const { x, y } = getPlace(index);
        const position = { x: along - shift + x, y };
        placeBody(model, position, 0, 0.5, pose);
        model.sway?.(clock, passed, 0, pose, 1, 1);
    });
    const frame =
        chosen.center === EVERYONE
            ? FRAMES.all
            : isDeer(chosen.center)
              ? FRAMES.deer
              : FRAMES.person;
    const part = 1 - Math.exp(-CAMERA_PACE * real);
    for (const [name, wanted] of Object.entries({ ...middle, ...frame }))
        seen[name] += (wanted - seen[name]) * part;
    look(camera, view, { x: along - shift + seen.x, z: seen.y }, seen);
    renderer.render(scene, camera);
});
