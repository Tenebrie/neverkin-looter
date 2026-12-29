// Plays a crowded fight in Chrome and compares frame times with the target from CLAUDE.md.
// Options: --only sapflow (or standing, swarm, rift, or any other skill)
//          --place wetfield for the rift that is entered, instead of the one that comes up by itself
//          --only town for the game as it starts: the middle of town, without any monsters
//          --class hexdealer for another class than Warden
//          --weapon lightningStaff,kindlingPouch for what is in the hands, or only one. Without it they are bare
//          --anyway to measure while someone is playing, which it refuses otherwise, as both would
//          slow down
//          --hz 120 --width 1728 --height 909 --ratio 2 --webgpu
//          --tune picture.look=9 for a value of the terminal's `tune`, or several with commas between
//          --query wet, added to the game's address
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { INTERACT, SLOTS } from '../src/client/bindings.ts';
import { giveBuff } from '../src/sim/buffs.ts';
import { getHighestLevel } from '../src/sim/levels.ts';
import { getSkillIn } from '../src/sim/skills.ts';
import { spawnActor } from '../src/sim/world.ts';
import { content } from '../src/content/gameContent.ts';
import { createGame } from '../src/server/game.ts';
import { serve } from '../src/server/webSocketServer.ts';
import { findRunningGames, findStatsFiles } from './runningGames.ts';

const PORT = 5321;
const MONSTERS = 150;
/** Bloom rats that come at the player from all sides, on top of the others, from `swarm` on. */
const SWARM = 12;
const SECONDS = 3;
/** A whole run takes well under a minute, so after this long something is stuck. */
const TIME_LIMIT = 90;

const { values } = parseArgs({
    options: {
        hz: { type: 'string', default: '120' },
        width: { type: 'string', default: '1728' },
        height: { type: 'string', default: '909' },
        ratio: { type: 'string', default: '2' },
        // WebGL 2 is the default because it is slower, and what players on a network get.
        webgpu: { type: 'boolean', default: false },
        only: { type: 'string' },
        // One that people play. `player` is only for tests.
        class: { type: 'string', default: 'warden' },
        weapon: { type: 'string' },
        tune: { type: 'string', default: '' },
        place: { type: 'string' },
        anyway: { type: 'boolean', default: false },
        query: { type: 'string', default: '' },
    },
});

// Also in other worktrees, and with `npm run play`.
const statsFiles = findStatsFiles(resolve(import.meta.dirname, '..'));
const isSomeonePlaying = () => findRunningGames(statsFiles).length > 0;
if (!values.anyway && isSomeonePlaying()) {
    console.error(
        'Someone is playing, which would slow down both. Pause the game, or add --anyway.',
    );
    process.exit(2);
}

const held = values.weapon?.split(',') ?? [];
for (const kind of held) if (!content.items[kind]) throw new Error(`There is no item ${kind}`);

const tuned = JSON.stringify(
    Object.fromEntries(
        values.tune
            .split(',')
            .filter(Boolean)
            .map((one) => one.split('='))
            .map(([name, value]) => [name, Number(value)]),
    ),
);

const budget = 1000 / (Number(values.hz) * 0.8);

const spawner = { kind: 'grunt', limit: MONSTERS, interval: 0.02, minDistance: 8 };
// With every skill open.
const levels = { ...content.levels, start: getHighestLevel(content.levels) };
const isTown = values.only === 'town';
const played = isTown ? content : { ...content, spawner, levels };
// With a terminal, which `--place` needs.
const access = {};
const game = createGame(played, values.class, () => 1, undefined, undefined, undefined, access);
const server = await serve(game, '127.0.0.1', 0);
const client = spawn('npx', ['rsbuild', 'dev', '--port', `${PORT}`, '--strict-port'], {
    stdio: ['ignore', 'pipe', 'inherit'],
    detached: true,
    // Others may change the code meanwhile, and a reload would start the page's game over.
    env: { ...process.env, STEADY_PAGES: '1' },
});
// Also after a crash, or the server would live on and keep the terminal waiting.
process.on('exit', () => {
    try {
        process.kill(-client.pid);
    } catch {
        // It has already stopped.
    }
});
setTimeout(() => {
    console.error(`Stopped, because the run took more than ${TIME_LIMIT} seconds.`);
    process.exit(1);
}, TIME_LIMIT * 1000).unref();
const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'],
});
const keepAlive = setInterval(() => {
    for (const actor of game.world.actors) {
        if (actor.kind !== values.class) continue;
        actor.health = 100;
        // Use skills as often as possible, for the most effects at once.
        actor.cooldowns = {};
        // The largest hand, for whoever has one.
        if (actor.kind === 'hexdealer') giveBuff(content, actor, 'tower', actor.id, { stacks: 5 });
        if (actor.kind === 'warden') giveBuff(content, actor, 'sap', actor.id, { stacks: 100 });
    }
}, 10);

try {
    await new Promise((resolve, reject) => {
        client.stdout.on('data', (data) => /ready|built/i.test(`${data}`) && resolve());
        client.on('exit', () => reject(new Error('The client did not start')));
    });
    const page = await browser.newPage({
        viewport: { width: Number(values.width), height: Number(values.height) },
        deviceScaleFactor: Number(values.ratio),
    });
    await page.addInitScript(
        ({ url, webgpu, kind, tuned }) => {
            window.gameConfig = { server: url };
            // Otherwise the game starts by asking.
            localStorage.setItem('entailorment-class', kind);
            localStorage.setItem('entailorment-tuning', tuned);
            if (!webgpu) Object.defineProperty(navigator, 'gpu', { value: undefined });
        },
        { url: `ws://127.0.0.1:${server.port}`, webgpu: values.webgpu, kind: values.class, tuned },
    );
    await page.goto(`http://localhost:${PORT}/${values.query ? `?${values.query}` : ''}`);
    await page.locator('body[data-ready="true"]').waitFor({ state: 'attached' });
    await page.mouse.move(Number(values.width) * 0.6, Number(values.height) * 0.45);
    // The town settles, such as shaders and pictures that are still on their way.
    if (isTown) await page.waitForTimeout(3000);
    else while (game.world.actors.length < MONSTERS * 0.9) await page.waitForTimeout(100);

    if (held.length > 0) {
        const player = game.world.actors.find(({ kind }) => kind === values.class);
        const [mainHand, offHand] = held.map((kind) => ({ id: game.world.nextId++, kind }));
        const worn = { ...player.inventory.worn, mainHand, ...(offHand && { offHand }) };
        player.inventory = { ...player.inventory, worn };
    }

    const measure = () =>
        page.evaluate(
            (ms) =>
                new Promise((resolve) => {
                    const frames = [];
                    const end = performance.now() + ms;
                    let last;
                    const onFrame = (now) => {
                        if (last !== undefined) frames.push(now - last);
                        last = now;
                        if (now < end) requestAnimationFrame(onFrame);
                        else resolve(frames.sort((a, b) => a - b));
                    };
                    requestAnimationFrame(onFrame);
                }),
            SECONDS * 1000,
        );

    const backend = values.webgpu ? 'WebGPU' : 'WebGL 2';
    console.log(
        `${backend}, ${isTown ? 'no' : MONSTERS} monsters. 95% of frames must take ${budget.toFixed(1)} ms.\n`,
    );
    const scenes = SLOTS.flatMap(({ slot, code }) => {
        const name = getSkillIn(content, { kind: values.class }, slot);
        if (name === undefined || slot === 'dodge') return [];
        // Its name with bare hands says nothing about what is used now.
        return [{ name: held.length > 0 ? name.replace(/BareHands$/, '') : name, code }];
    });
    const hold = (code, down) => {
        const buttons = { Mouse0: 'left', Mouse2: 'right' };
        const button = buttons[code];
        const device = button ? page.mouse : page.keyboard;
        const argument = button ? { button } : code;
        return down ? device.down(argument) : device.up(argument);
    };
    /** A ring of rats around the player, which stay for the scenes after. */
    const addSwarm = () => {
        const { position } = game.world.actors.find(({ kind }) => kind === values.class);
        for (let index = 0; index < SWARM; index++) {
            const angle = (index / SWARM) * Math.PI * 2;
            const [x, y] = [Math.cos(angle) * 4, Math.sin(angle) * 4];
            spawnActor(game.world, content, 'swarmRat', { x: position.x + x, y: position.y + y });
        }
    };
    const enterRift = async () => {
        const player = game.world.actors.find(({ kind }) => kind === values.class);
        const stone = content.room.entities.find(({ kind }) => kind === 'riftstone');
        player.position = { x: stone.position.x, y: stone.position.y + 2 };
        if (values.place) {
            const line = `rift --in ${values.place}`;
            const answer = await page.evaluate((text) => window.game.run(text), line);
            if (!game.world.rift) throw new Error(`No rift in ${values.place}: ${answer}`);
        }
        while (!game.world.rift) {
            await page.keyboard.press(INTERACT.code);
            await page.waitForTimeout(100);
        }
        const monster = game.world.actors.find(({ asleep }) => asleep);
        player.position = { ...monster.position };
    };
    const all = [
        ...(isTown ? [{ name: 'town' }] : []),
        { name: 'standing' },
        { name: 'swarm', begin: addSwarm },
        ...scenes.map(({ name, code }) => ({
            name,
            begin: () => hold(code, true),
            end: () => hold(code, false),
        })),
        { name: 'rift', begin: enterRift },
    ];
    for (const { name, begin, end } of all) {
        if (values.only && values.only !== name) continue;
        await begin?.();
        await page.waitForTimeout(500);
        const frames = await measure();
        await end?.();
        // They may have started since, and shouldn't be slowed down any longer than necessary.
        if (!values.anyway && isSomeonePlaying()) {
            console.error('Someone started playing, so this stopped. Ignore any results above.');
            process.exitCode = 2;
            break;
        }
        const at = (share) => frames[Math.floor(share * (frames.length - 1))];
        const isSlow = at(0.95) > budget;
        if (isSlow) process.exitCode = 1;
        const times = [0.5, 0.95, 1].map((share) => at(share).toFixed(1).padStart(6)).join('');
        console.log(
            `${isSlow ? 'SLOW' : 'ok  '} ${name.padEnd(16)} median, 95%, worst: ${times} ms`,
        );
    }
} finally {
    clearInterval(keepAlive);
    await browser.close();
    await server.close();
    client.removeAllListeners('exit');
}
process.exit();
