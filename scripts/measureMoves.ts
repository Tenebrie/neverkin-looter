// Plays moves and gaits on bodies in Node, without a browser, and prints how they move in numbers: how fast each part
// goes and when, which starts and settles first, how long the parts of a move take, and whether feet on the ground slide.
//   npm run moves:measure -- slash,cleave --bodies dancer,witch --weapons sword
//   npm run moves:measure -- run,jog,backwards,stop --bodies witch
//   npm run moves:measure -- run --bodies monsters                 the feet of all of them, each as fast as it goes
//   npm run moves:measure -- jog --bodies witch --commit main      also as it was there
//   npm run moves:measure -- slash --weapons sword --commit HEAD --picture logs/moves/paths.png
//   npm run moves:measure -- all --order                           when each part is fastest, in every move of a weapon
// Besides moves there are stand, walk, jog, run, backwards, aside, turn, circle, start, stop and fight, see
// `motionScripts.ts`. Bodies are names of models, such as witchMan, or of actors, such as brute.
// `--speed 5` is for those who should go at another speed than their own, `--rate 60` for fewer steps a second than 120,
// `--lasts 0.23,0.27` for how long the wind-up and the recovery of a move take, and `--feet` prints only what feet do.
// `--order` prints a line for each move instead, with one weapon for each way to hold them that it fits: when hips, chest,
// head, hand and weapon are at their top speed around the hit. In a strike with weight each comes after the one before it.
// `--picture` draws a path for each part with a dot for every frame, from the side and from the game's camera, and the
// speeds below. With `--commit`, that version is on the left. It draws the first body with the first move. An .svg needs
// nothing else, and for a .png Chrome turns it into one.
//
// Times are in milliseconds after the hit of a move, or after the start. A foot stands while its lowest spot is less than
// 1.2 cm over the ground. It slides if a spot less than 5 cm up is faster than 0.2 m/s, which feet that are put down or
// leave also do for a moment. What bends only on the graphics card can't be measured here.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import * as THREE from 'three/webgpu';
import type { ActorDef } from '../src/sim/content.ts';
import type { WeaponName } from '../src/sim/models.ts';
import { WEAPON_NAMES } from '../src/sim/models.ts';
import type { Move } from '../src/sim/vfx.ts';
import { MOVES } from '../src/sim/vfx.ts';
import { getOwn, measurePart, measurePhases, measureTreads } from './motionNumbers.ts';
import type { Drawn } from './motionPicture.ts';
import { drawMotion } from './motionPicture.ts';
import type { Game, Recording } from './motionRecorder.ts';
import { findBody, loadGame, record } from './motionRecorder.ts';
import { getScript } from './motionScripts.ts';
import { unpackGame } from './unpackGame.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const USAGE =
    'Usage: npm run moves:measure -- <moves or gaits> [--bodies witch] [--weapons sword] [--speed 3.5] [--rate 120] ' +
    '[--lasts 0.38,0.36] [--feet] [--order] [--commit HEAD] [--picture logs/moves/paths.png]';

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        bodies: { type: 'string', default: 'witch' },
        weapons: { type: 'string', default: 'none' },
        speed: { type: 'string' },
        rate: { type: 'string', default: '120' },
        lasts: { type: 'string', default: '0.38,0.36' },
        feet: { type: 'boolean', default: false },
        order: { type: 'boolean', default: false },
        commit: { type: 'string' },
        picture: { type: 'string' },
    },
});
const split = (list: string) => list.split(',').filter((one) => one !== '');
const moves = positionals.flatMap(split);
const [windup = NaN, recovery = NaN] = split(values.lasts).map(Number);
const step = 1 / Number(values.rate);
if (moves.length === 0 || !(windup > 0 && recovery > 0) || !(step > 0 && step < 0.1)) {
    console.error(USAGE);
    process.exit(2);
}

const toMs = (seconds: number | undefined) =>
    seconds === undefined ? '-' : `${Math.round(seconds * 1000)}`;
const printTable = (rows: readonly (readonly string[])[]) => {
    const widths = rows[0]?.map((_, column) => Math.max(...rows.map((row) => row[column]!.length)));
    for (const row of rows)
        console.log(
            `    ${row.map((cell, column) => (column === 0 ? cell.padEnd(widths![column]!) : cell.padStart(widths![column]!))).join('  ')}`,
        );
};

function printParts({ parts, body, from }: Recording, isMove: boolean) {
    const measured = [...parts].map(([name, track]) => ({
        name,
        ...measurePart(getOwn(track, body), step, from),
    }));
    printTable([
        ['', 'top m/s', 'at ms', 'starts', 'settles'],
        ...measured.map(({ name, top, topAt, starts, settles }) => [
            ...[name, top.toFixed(1), toMs(topAt), toMs(starts), toMs(settles)],
        ]),
    ]);
    if (!isMove) return;
    const list = (key: 'starts' | 'settles') =>
        measured
            .filter((one) => one[key] !== undefined)
            .toSorted((a, b) => a[key]! - b[key]!)
            .map(({ name }) => name)
            .join(', ');
    console.log(`    starts: ${list('starts')}\n    settles: ${list('settles')}`);
    const leading = parts.has('weapon') ? 'weapon' : 'right hand';
    const track = parts.get(leading);
    const phases = track && measurePhases(getOwn(track, body), step, from);
    if (phases)
        console.log(
            `    ${leading}: wind-up ${toMs(phases.windup)} ms, hold ${toMs(phases.hold)}, strike ${toMs(phases.strike)}, ` +
                `recovery ${toMs(phases.recovery)}, on after the hit for ${(phases.after * 100).toFixed(0)} cm`,
        );
}

/** Around a hit, in seconds before and after: a wind-up may be faster than the strike. */
const STRIKE = { before: 0.1, after: 0.12 };
/** In a strike that starts from the ground, one after the other. */
const ORDER = ['hips', 'chest', 'head', 'hand', 'weapon'] as const;

/** When each part is at its fastest in every move, with each kind of weapon that does it. */
function printOrder(game: Game, name: string, wanted: readonly string[]) {
    const { getClip, weaponModels } = game;
    const weapons = new Map(
        (Object.keys(weaponModels) as WeaponName[]).map((one) => [weaponModels[one].grip, one]),
    );
    const names = wanted.includes('all') ? [...MOVES.melee, ...MOVES.ranged] : (wanted as Move[]);
    const rows = names.flatMap((move) =>
        [...weapons].flatMap(([grip, weapon]) => {
            if (!getClip(move, grip)) return [];
            const script = getScript(move, 0, { windup, recovery });
            const { parts, body, from } = record(THREE, game, { name, weapon }, script, step);
            const first = Math.max(0, Math.round((-STRIKE.before - from) / step));
            const last = Math.round((STRIKE.after - from) / step);
            const measure = (part: string) =>
                measurePart(
                    getOwn(parts.get(part) ?? [], body).slice(first, last),
                    step,
                    from + first * step,
                );
            const [left, right] = [measure('left hand'), measure('right hand')];
            const hand = right.top >= left.top ? right : left;
            const times = ORDER.map((part) => (part === 'hand' ? hand : measure(part)).topAt);
            const own = times.slice(0, 4);
            const spread = Math.max(...own) - Math.min(...own);
            return [[move, weapon, ...times.map(toMs), toMs(spread)]];
        }),
    );
    printTable([['', 'weapon', ...ORDER, 'body within ms'], ...rows]);
}

function printFeet({ feet }: Recording) {
    if (feet.size === 0) return console.log('    no feet on the ground');
    printTable([
        ['foot', 'stands', 'slides m/s', 'worst tenth', 'near ground sliding', 'deep cm'],
        ...[...feet].map(([name, treads]) => {
            const { stands, usual, worst, slides, deep } = measureTreads(treads, step);
            return [
                ...[name, `${Math.round(stands * 100)}%`, usual.toFixed(2), worst.toFixed(2)],
                ...[`${Math.round(slides * 100)}%`, (deep * 100).toFixed(1)],
            ];
        }),
    ]);
}

// What is made without a canvas or a graphics card complains, and nothing here is drawn.
console.warn = () => {};
const old = values.commit ? unpackGame(values.commit) : undefined;
try {
    const versions: { title: string; game: Game }[] = [
        ...(old ? [{ title: values.commit!, game: await loadGame(old.folder) }] : []),
        { title: 'now', game: await loadGame(ROOT) },
    ];
    const now = versions.at(-1)!.game;
    const bodies = split(values.bodies).flatMap((name) =>
        name === 'monsters'
            ? Object.entries(now.content.actors as Record<string, ActorDef>)
                  .filter(([, { team, moveSpeed }]) => team === 'monsters' && moveSpeed > 0)
                  .map(([kind]) => kind)
            : [name],
    );
    const drawn: Drawn[] = [];
    if (values.order)
        for (const { title, game } of versions)
            for (const name of bodies) {
                console.log(`${name}${versions.length > 1 ? `, ${title}` : ''}`);
                printOrder(game, name, moves);
            }
    for (const move of values.order ? [] : moves)
        for (const name of bodies)
            for (const held of split(values.weapons)) {
                if (held !== 'none' && !(WEAPON_NAMES as readonly string[]).includes(held))
                    throw new Error(`There is no weapon ${held}`);
                const isFirst = drawn.length === 0;
                for (const { title, game } of versions) {
                    const speed = Number(values.speed ?? findBody(game, name).speed);
                    const script = getScript(move, speed, { windup, recovery });
                    const weapon = held === 'none' ? undefined : (held as WeaponName);
                    const one = record(THREE, game, { name, weapon }, script, step);
                    const label = `${name}, ${move}${weapon ? `, ${weapon}` : ''}${versions.length > 1 ? `, ${title}` : ''}`;
                    console.log(label);
                    if (!values.feet) printParts(one, script.act(0).move !== undefined);
                    printFeet(one);
                    if (isFirst && values.picture)
                        drawn.push({ title: label, step, from: script.from, parts: one.parts });
                }
            }
    if (values.picture) {
        const svg = drawMotion(drawn);
        mkdirSync(dirname(resolve(values.picture)), { recursive: true });
        if (values.picture.endsWith('.svg')) writeFileSync(values.picture, svg);
        else await writePng(svg, values.picture);
        console.log(values.picture);
    }
} catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
} finally {
    old?.remove();
}

async function writePng(svg: string, path: string) {
    const { chromium } = await import('@playwright/test');
    const browser = await chromium.launch({ channel: 'chrome' });
    try {
        const page = await browser.newPage();
        await page.setContent(`<style>body{margin:0}</style>${svg}`);
        await page.locator('svg').screenshot({ path });
    } finally {
        await browser.close();
    }
}
