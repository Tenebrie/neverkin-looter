// Photographs the game in Chrome, as a scene file describes: where everyone stands, what happens,
// and when to take pictures. The game runs on its own server and port, apart from any game being
// played.
//   node scripts/photograph.mjs <scene.mjs> [--class warden] [--out logs/photos/<scene>] [--query wet]
//     [--level 1] [--port 5331]
//
// The player starts at the highest level, with every skill open, unless `--level` says otherwise.
// `--port` lets several run at once, each with its own `--out`.
// `--query` is added to the game's address, such as `wet` for `?wet`.
//
// A scene file exports a default async function that gets the tools below. It may also export
// `prepare(content)`, which returns changed content before the game starts, such as a class that
// always lands critical hits. With `export const isChoosing = true`, it starts where players choose a
// character, with nobody in the game, so `hero()` is undefined at first.
//
// For a view other than the game's, such as from the side at eye level, set
// `window.gameConfig.camera` in the page, see `src/client/gameWindow.ts`, and unset it to go back.
//
// The client predicts its own player, so move the player on the server only before the scene
// starts acting, or while it stands still: a player moved mid-skill disagrees with the client, and
// the skill is lost. Move monsters freely.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { content as gameContent } from '../src/content/gameContent.ts';
import { createGame } from '../src/server/game.ts';
import { serve } from '../src/server/webSocketServer.ts';
import { giveBuff } from '../src/sim/buffs.ts';
import { getActorDef } from '../src/sim/content.ts';
import { getHighestLevel } from '../src/sim/levels.ts';
import { fitsSlot } from '../src/sim/items.ts';
import { spawnActor } from '../src/sim/world.ts';

/** A scene takes seconds, so after this long something is stuck. */
const TIME_LIMIT = 180;

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        class: { type: 'string', default: 'warden' },
        out: { type: 'string' },
        level: { type: 'string' },
        query: { type: 'string', default: '' },
        port: { type: 'string', default: '5331' },
    },
});
const PORT = Number(values.port);
const [sceneFile] = positionals;
if (!sceneFile) {
    console.error(
        'Usage: node scripts/photograph.mjs <scene.mjs> [--class warden] [--out dir] [--query wet]',
    );
    process.exit(2);
}
const scene = await import(pathToFileURL(resolve(sceneFile)).href);
const out = resolve(values.out ?? `logs/photos/${basename(sceneFile, '.mjs')}`);
mkdirSync(out, { recursive: true });
const kind = values.class;

const start = Number(values.level ?? getHighestLevel(gameContent.levels));
const leveled = { ...gameContent, levels: { ...gameContent.levels, start } };
const content = scene.prepare ? scene.prepare(leveled) : leveled;
const isChoosing = scene.isChoosing === true;
const game = createGame(
    content,
    isChoosing ? undefined : kind,
    () => 5,
    undefined,
    undefined,
    undefined,
    {},
);
const server = await serve(game, '127.0.0.1', 0);
const client = spawn('npx', ['rsbuild', 'dev', '--port', `${PORT}`, '--strict-port'], {
    stdio: ['ignore', 'pipe', 'inherit'],
    detached: true,
    // Others may change the code meanwhile, and a reload would start the page's game over.
    env: { ...process.env, STEADY_PAGES: '1' },
});
process.on('exit', () => {
    try {
        process.kill(-client.pid);
    } catch {
        // It has already stopped.
    }
});
setTimeout(() => {
    console.error(`Stopped, because the scene took more than ${TIME_LIMIT} seconds.`);
    process.exit(1);
}, TIME_LIMIT * 1000).unref();
await new Promise((ready) =>
    client.stdout.on('data', (data) => /ready|built/i.test(`${data}`) && ready()),
);

const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
const shots = [];
try {
    const page = await browser.newPage({
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 2,
    });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await page.addInitScript(
        ([url, kind]) => {
            window.gameConfig = { server: url };
            localStorage.setItem('entailorment-class', kind);
        },
        [`ws://127.0.0.1:${server.port}`, kind],
    );
    await page.goto(`http://localhost:${PORT}/${values.query ? `?${values.query}` : ''}`);
    const started = isChoosing ? '#characters:not([hidden])' : 'body[data-ready="true"]';
    await page.locator(started).waitFor({ state: 'attached' });

    const { world } = game;
    const wait = (ms) => page.waitForTimeout(ms);
    /** Waits until the check holds, and says whether it did in time. */
    const until = async (check, ms = 5000) => {
        for (const start = Date.now(); Date.now() - start < ms; await wait(16))
            if (check()) return true;
        return check();
    };
    const hero = () => world.actors.find((actor) => actor.kind === kind);
    if (!isChoosing && !(await until(hero))) throw new Error('The player never appeared');

    const tools = {
        page,
        game,
        world,
        content,
        hero,
        wait,
        until,
        /**
         * Runs a line as if it was typed into the game's terminal, such as `spawn swarmRat rare` or
         * `tune light.lamps 2`, and resolves with what it says. It goes by where the pointer is.
         */
        run: (line) => page.evaluate((text) => window.game.run(text), line),
        /** Adds an actor of this kind where it says, with these buffs given by the player. */
        spawn(actorKind, [x, y], buffs = {}) {
            const actor = spawnActor(world, content, actorKind, { x, y });
            for (const [buff, stacks] of Object.entries(buffs))
                giveBuff(content, actor, buff, hero().id, { stacks });
            return actor;
        },
        /** Gives anyone, the player too, stacks of a buff from the player. */
        give(actor, buff, stacks = 1) {
            giveBuff(content, actor, buff, hero().id, { stacks });
        },
        /** Takes an actor out of the world, if it is still there. */
        remove(actor) {
            world.actors = world.actors.filter((other) => other !== actor);
        },
        /** Puts an item on the player, in the first slot of its body that takes it. */
        wear(itemKind) {
            const me = hero();
            const { slots } = getActorDef(content, me).body;
            const slot = slots.find((one) => fitsSlot(content.items[itemKind], one)).name;
            me.inventory = {
                ...me.inventory,
                worn: { ...me.inventory.worn, [slot]: { id: world.nextId++, kind: itemKind } },
            };
        },
        /** Saves a picture of the page, or of a part of it, in CSS pixels. */
        async shoot(name, clip) {
            const path = `${out}/${name}.png`;
            await page.screenshot({ path, ...(clip && { clip }) });
            shots.push(path);
            return path;
        },
        /** Several pictures in a row, this many milliseconds apart, as `<name>-0.png` and on. */
        async burst(name, count = 3, gap = 110, clip) {
            for (let index = 0; index < count; index++) {
                if (index > 0) await wait(gap);
                await tools.shoot(`${name}-${index}`, clip);
            }
        },
    };
    await scene.default(tools);
} catch (error) {
    errors.push(`scene: ${error instanceof Error ? (error.stack ?? error.message) : error}`);
} finally {
    await browser.close();
    await server.close();
}
console.log(JSON.stringify({ shots, errors }, null, 4));
process.exit(errors.some((error) => error.startsWith('scene:')) ? 1 : 0);
