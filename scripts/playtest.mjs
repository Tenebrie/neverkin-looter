// Lets an agent play the game in steps: it says what to do, the game goes on for just that long,
// stands still again, and gives pictures of what a player would see.
//   npm run playtest -- start <name> [--class sentinel] [--level 1] [--seed 5] [--port 5360]
//   npm run playtest -- do <name> "<actions>" [--expect "..."] [--guess 1.5] [--saw "..."] [--took 2]
//   npm run playtest -- stop <name>        also prints how the guesses compared
//
// Actions follow each other, with `;` between them:
//   hold W+D 0.5     hold keys for so many seconds       press Space    a short press
//   down W / up W    keep a key down across actions      wait 0.5       let time pass
//   click 700 300    left click there, `click right 700 300` for the other button
//   point 700 300    move the pointer                    drag 100 200 300 400
//   wheel 1          scroll down, -1 is up               type hello     type text
//   look             a picture on the way, besides the one at the end
// Mouse buttons are also keys, LMB and RMB, such as `hold LMB 1`. The picture's pixels are the places.
//
// --expect says what the picture should show, and --guess how many seconds something will take. The next
// `do` answers with --saw, and with --took once it is known. All of it goes into `diary.jsonl`, next to
// the pictures in `logs/playtests/<name>/`. `problems.txt` there holds errors, which a player can't see.
//
// It starts as someone new to the game: at the list of characters, which is empty, and without the debug
// terminal. --class skips that, and --level goes on from a higher level. A game that hasn't been played for half an hour stops by itself.
import { spawn } from 'node:child_process';
import {
    appendFileSync,
    existsSync,
    mkdirSync,
    openSync,
    readFileSync,
    writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { findMisses, summarizeMisses } from './playDiary.ts';
import { parsePlayScript } from './playScript.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SIZE = { width: 1440, height: 810 };
/** What passes between two frames. */
const FRAME_MS = 1000 / 60;
/** For messages between the page and the server, which travel in real time. */
const DELIVERY_MS = 5;
const IDLE_MS = 30 * 60 * 1000;
const START_LIMIT_MS = 90_000;

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        class: { type: 'string' },
        level: { type: 'string' },
        seed: { type: 'string', default: '5' },
        port: { type: 'string', default: '5360' },
        expect: { type: 'string' },
        guess: { type: 'string' },
        saw: { type: 'string' },
        took: { type: 'string' },
    },
});
const [command, name = '', script = ''] = positionals;
if (!['start', 'do', 'stop', 'host'].includes(command) || !/^[\w-]+$/.test(name)) {
    console.error('Usage: npm run playtest -- start|do|stop <name> …, see the top of this script.');
    process.exit(2);
}
const folder = `${ROOT}logs/playtests/${name}`;
const portFile = `${folder}/control.json`;
const diaryFile = `${folder}/diary.jsonl`;
const problemsFile = `${folder}/problems.txt`;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

if (command === 'host') await host();
else if (command === 'start') await start();
else await ask();

/** Runs the game in the background, and returns once its first picture is there. */
async function start() {
    if (existsSync(folder)) {
        console.error(`${folder} exists already. Take another name.`);
        process.exit(1);
    }
    mkdirSync(folder, { recursive: true });
    const log = openSync(problemsFile, 'a');
    const options = ['class', 'level', 'seed', 'port'].flatMap((key) =>
        values[key] === undefined ? [] : [`--${key}`, values[key]],
    );
    const child = spawn(process.execPath, [process.argv[1], 'host', name, ...options], {
        cwd: ROOT,
        detached: true,
        stdio: ['ignore', log, log],
    });
    let hasEnded = false;
    child.on('exit', () => (hasEnded = true));
    for (const begin = Date.now(); !existsSync(portFile); await sleep(200))
        if (hasEnded || Date.now() - begin > START_LIMIT_MS) {
            if (!hasEnded) process.kill(child.pid);
            console.error(`The game did not start:\n${readFileSync(problemsFile, 'utf8')}`);
            process.exit(1);
        }
    child.unref();
    console.log(`The game stands still until you do something.\nPicture: ${folder}/000.jpg`);
    process.exit();
}

/** Hands a request to the game in the background. */
async function ask() {
    if (!existsSync(portFile)) {
        console.error(`No game called '${name}' has been started.`);
        process.exit(1);
    }
    const { port } = JSON.parse(readFileSync(portFile, 'utf8'));
    const { expect, guess, saw, took } = values;
    const request = {
        ...{ command, script, expect, saw },
        ...(guess !== undefined && { guess: Number(guess) }),
        ...(took !== undefined && { took: Number(took) }),
    };
    const answer = await fetch(`http://127.0.0.1:${port}/`, {
        method: 'POST',
        body: JSON.stringify(request),
    }).catch(() => undefined);
    console.log(answer ? await answer.text() : `'${name}' has ended.`);
    process.exitCode = answer?.ok ? 0 : 1;
}

async function host() {
    const { chromium } = await import('@playwright/test');
    const { content: gameContent } = await import('../src/content/gameContent.ts');
    const { createGame } = await import('../src/server/game.ts');
    const { serve } = await import('../src/server/webSocketServer.ts');
    const levels = { ...gameContent.levels, start: Number(values.level ?? 1) };
    const content = values.level ? { ...gameContent, levels } : gameContent;

    /** What the server goes by, once the game no longer runs by itself. */
    let stoppedAt;
    const readClock = () => stoppedAt ?? performance.now();
    const game = createGame(content, values.class, () => Number(values.seed));
    const server = await serve(game, '127.0.0.1', 0, undefined, undefined, readClock);
    const client = spawn('npx', ['rsbuild', 'dev', '--port', values.port, '--strict-port'], {
        cwd: ROOT,
        stdio: ['ignore', 'pipe', 'inherit'],
        detached: true,
        env: { ...process.env, STEADY_PAGES: '1' },
    });
    process.on('exit', () => {
        try {
            process.kill(-client.pid);
        } catch {
            // It has already stopped.
        }
    });
    await new Promise((ready, reject) => {
        client.stdout.on('data', (data) => /ready|built/i.test(`${data}`) && ready());
        client.on('exit', () =>
            reject(new Error(`The page did not start. Is ${values.port} taken?`)),
        );
    });

    const browser = await chromium.launch({ channel: 'chrome' });
    const page = await browser.newPage({ viewport: SIZE });
    const note = (text) => appendFileSync(problemsFile, `${text}\n`);
    page.on('pageerror', (error) => note(error.stack ?? error.message));
    page.on('console', (message) => message.type() === 'error' && note(message.text()));
    await page.clock.install();
    await page.addInitScript(
        ([url, kind]) => {
            window.gameConfig = { server: url };
            if (kind) localStorage.setItem('entailorment-class', kind);
        },
        [`ws://127.0.0.1:${server.port}`, values.class],
    );
    await page.goto(`http://localhost:${values.port}/`);
    await page.locator(values.class ? 'body[data-ready="true"]' : '#characters').waitFor({
        state: values.class ? 'attached' : 'visible',
    });
    // What still loads, such as models and pictures. A player sees it come in as well.
    await sleep(3000);
    // Pictures don't show the pointer, and a player always knows where it is.
    await page.evaluate(() => {
        const pointer = document.createElement('div');
        pointer.innerHTML =
            '<svg width="20" height="26" viewBox="0 0 20 26"><path d="M1 1v20l5-5 4 9 4-2-4-8h7z" fill="#fff" stroke="#000" stroke-width="1.5"/></svg>';
        pointer.style.cssText =
            'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;line-height:0';
        document.documentElement.append(pointer);
        window.addEventListener(
            'pointermove',
            ({ clientX, clientY }) =>
                (pointer.style.transform = `translate(${clientX}px, ${clientY}px)`),
            { capture: true },
        );
    });
    await page.mouse.move(SIZE.width / 2, SIZE.height / 2);
    stoppedAt = performance.now();
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 50));

    let frames = 0;
    let pictures = 0;
    const getSeconds = () => (frames * FRAME_MS) / 1000;
    let debt = 0;
    const pass = async (seconds) => {
        const count = Math.max(1, Math.round((seconds * 1000) / FRAME_MS));
        for (let index = 0; index < count; index++) {
            // The page's clock only takes whole milliseconds.
            debt += FRAME_MS;
            const whole = Math.floor(debt);
            debt -= whole;
            await page.clock.runFor(whole);
            stoppedAt += FRAME_MS;
            frames++;
            await sleep(DELIVERY_MS);
        }
    };
    const shoot = async () => {
        const path = `${folder}/${String(pictures++).padStart(3, '0')}.jpg`;
        await page.screenshot({ path, type: 'jpeg', quality: 88 });
        return path;
    };
    const BUTTONS = { Mouse0: 'left', Mouse2: 'right' };
    const act = async (step) => {
        switch (step.type) {
            case 'down':
            case 'up': {
                const button = BUTTONS[step.key];
                if (button) return page.mouse[step.type]({ button });
                return page.keyboard[step.type](step.key);
            }
            case 'point':
                return page.mouse.move(step.x, step.y);
            case 'wheel':
                return page.mouse.wheel(0, step.clicks * 100);
            case 'type':
                return page.keyboard.type(step.text);
            case 'wait':
                return pass(step.seconds);
        }
    };
    const play = async ({ script: actions, expect, guess, saw, took }) => {
        const steps = parsePlayScript(actions);
        for (const number of [guess, took])
            if (number !== undefined && !(number > 0)) throw new Error('Seconds are above 0');
        const from = getSeconds();
        const lines = [];
        const look = async () =>
            lines.push(`${(getSeconds() - from).toFixed(2)} s in: ${await shoot()}`);
        for (const step of steps) await (step.type === 'look' ? look() : act(step));
        // What was just pressed or pointed at shows a moment later.
        if (steps.at(-1)?.type !== 'wait') await pass(0.05);
        await look();
        const entry = { number: pictures - 1, from, to: getSeconds(), script: actions };
        const said = { expect, guess, saw, took };
        appendFileSync(diaryFile, `${JSON.stringify({ ...entry, ...said })}\n`);
        return `${lines.join('\n')}\nPlayed so far: ${getSeconds().toFixed(1)} s`;
    };
    const summarize = () => {
        const text = existsSync(diaryFile) ? readFileSync(diaryFile, 'utf8') : '';
        const misses = findMisses(
            text
                .split('\n')
                .filter(Boolean)
                .map((line) => JSON.parse(line)),
        );
        const { median, slower, faster, count } = summarizeMisses(misses);
        return [
            `Played ${getSeconds().toFixed(1)} s, ${pictures} pictures in ${folder}`,
            ...misses.map(
                ({ number, expect, guess, took, ratio }) =>
                    `${String(number).padStart(4)}  guessed ${guess} s, took ${took} s (×${ratio.toFixed(2)})  ${expect}`,
            ),
            count > 0
                ? `${count} guesses: ×${median.toFixed(2)} in the middle, ${slower} took clearly longer, ${faster} clearly shorter.`
                : 'No guesses were answered.',
        ].join('\n');
    };

    await shoot();
    let idle;
    const stop = async () => {
        await browser.close();
        await server.close();
        process.exit();
    };
    const stayAwake = () => {
        clearTimeout(idle);
        idle = setTimeout(stop, IDLE_MS);
    };
    stayAwake();
    let last = Promise.resolve();
    const control = createServer((request, response) => {
        let body = '';
        request.on('data', (data) => (body += data));
        request.on('end', () => {
            stayAwake();
            // One after the other, as they share the game.
            last = last.then(async () => {
                try {
                    const asked = JSON.parse(body);
                    const isEnd = asked.command === 'stop';
                    response.end(isEnd ? summarize() : await play(asked), () => isEnd && stop());
                } catch (error) {
                    response.statusCode = 400;
                    response.end(error instanceof Error ? error.message : `${error}`);
                }
            });
        });
    });
    control.listen(0, '127.0.0.1', () =>
        writeFileSync(portFile, JSON.stringify({ port: control.address().port, pid: process.pid })),
    );
}
