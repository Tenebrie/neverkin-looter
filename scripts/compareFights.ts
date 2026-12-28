// Whether the game still plays exactly as in another commit, for changes that should change nothing.
// Usage: npm run fights -- [commit, default main] [--fights <number, default 24>] [--without <monsters or buffs>] [--ignore <fields>]
//
// Plays the same random fights in both, half of them in rifts, and compares the whole world and all
// events of every tick. Where they part, it says at which tick and what differs first. It takes the
// files as they are here, and neither draws, predicts nor sends anything, which the game tests do.
// Monsters and buffs that only one of them has stay away from all fights, as others would come in their place.
// Name those that changed on purpose, with commas between them, to compare everything else.
// With `--ignore`, fields of these names don't count wherever they are, such as one that events have gained.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { FightGame, FightTick } from '../tests/support/randomFights.ts';
import { listChoices, playFight } from '../tests/support/randomFights.ts';
import { findDifference } from './findDifference.ts';

const HERE = resolve(import.meta.dirname, '..');
const SECONDS = 40;
/** For each of the two games. */
const PROCESSES = 3;

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        fights: { type: 'string', default: '24' },
        // For the processes that this starts: where the game is, and which fights to play.
        play: { type: 'string' },
        seeds: { type: 'string', default: '' },
        // Monsters and buffs that stay away.
        without: { type: 'string', default: '' },
        // Fields that may differ.
        ignore: { type: 'string', default: '' },
        // Prints the whole of this tick instead of a hash of each.
        show: { type: 'string' },
    },
});

async function loadGame(root: string): Promise<FightGame> {
    const load = (file: string) => import(join(root, 'src', file)) as Promise<FightGame>;
    const [{ content }, { createSimulation }, { createWorld, spawnActor }, { rollItem }] =
        await Promise.all([
            load('content/gameContent.ts'),
            load('sim/simulation.ts'),
            load('sim/world.ts'),
            load('sim/affixes.ts'),
        ]);
    const without = values.without.split(',');
    return { content, createSimulation, createWorld, spawnActor, rollItem, without };
}

async function play(root: string, seeds: readonly number[], shown: number | undefined) {
    const game = await loadGame(root);
    const ignored = new Set(values.ignore.split(','));
    const describe = ({ world, events, errors }: FightTick) =>
        JSON.stringify({ errors, events, world }, (name, value: unknown) =>
            name !== '' && ignored.has(name) ? undefined : value,
        );
    for (const seed of seeds)
        for await (const moment of playFight(game, seed, SECONDS)) {
            if (shown === undefined) {
                const hash = createHash('sha1').update(describe(moment)).digest('base64');
                console.log(`${seed} ${moment.tick} ${hash}`);
            } else if (moment.tick === shown) {
                console.log(describe(moment));
                return;
            }
        }
}

/** One of the two games, and which monsters and buffs stay away from its fights. */
interface Side {
    root: string;
    without: readonly string[];
}

/** The monsters and buffs that only one of two games has. */
async function findNew(roots: readonly [string, string]): Promise<string[]> {
    const [old = [], own = []] = await Promise.all(
        roots.map(async (root) => listChoices((await loadGame(root)).content)),
    );
    return [
        ...old.filter((kind) => !own.includes(kind)),
        ...own.filter((kind) => !old.includes(kind)),
    ];
}

/** Plays in a process of its own, so that several can play at once. */
const run = ({ root, without }: Side, seeds: readonly number[], shown?: number): Promise<string> =>
    new Promise((done, fail) => {
        const show = shown === undefined ? [] : ['--show', `${shown}`];
        const child = spawn(
            process.execPath,
            [
                import.meta.filename,
                '--play',
                root,
                '--seeds',
                seeds.join(),
                '--without',
                without.join(),
                '--ignore',
                values.ignore,
                ...show,
            ],
            { stdio: ['ignore', 'pipe', 'inherit'] },
        );
        const parts: Buffer[] = [];
        child.stdout.on('data', (part: Buffer) => parts.push(part));
        child.on('close', (code) => {
            if (code === 0) done(Buffer.concat(parts).toString());
            else fail(new Error(`The fights in ${root} broke off`));
        });
    });

/** Whether there is anything to compare, as a game is always the same as itself. */
function hasChanged(commit: string): boolean {
    const { status } = spawnSync('git', ['diff', '--quiet', commit, '--', 'src'], { cwd: HERE });
    return status !== 0;
}

/** Plays all fights of one game, divided over a few processes, and returns a line for every tick. */
async function runAll(side: Side, seeds: readonly number[]): Promise<string[]> {
    const size = Math.ceil(seeds.length / PROCESSES);
    const parts = Array.from({ length: PROCESSES }, (_, index) =>
        seeds.slice(index * size, (index + 1) * size),
    ).filter((part) => part.length > 0);
    const outs = await Promise.all(parts.map((part) => run(side, part)));
    return outs.flatMap((out) => out.trim().split('\n'));
}

async function compare(commit: string, fights: number): Promise<boolean> {
    const place = mkdtempSync(join(tmpdir(), 'entailorment-fights-'));
    try {
        const files = execFileSync('git', ['archive', commit, 'src'], {
            cwd: HERE,
            maxBuffer: 2 ** 30,
        });
        execFileSync('tar', ['-x', '-C', place], { input: files });
        writeFileSync(join(place, 'package.json'), '{ "type": "module" }');
        const seeds = Array.from({ length: fights }, (_, index) => index + 1);
        const added = await findNew([place, HERE]);
        if (added.length > 0)
            console.log(`Without ${added.join(', ')}, as only one of them has these`);
        const without = [...added, ...values.without.split(',')];
        const [then, now] = [
            { root: place, without },
            { root: HERE, without },
        ];
        const [before, after] = await Promise.all([runAll(then, seeds), runAll(now, seeds)]);
        const parting = after.findIndex((line, index) => line !== before[index]);
        if (parting < 0 && before.length === after.length) {
            console.log(
                `The same as ${commit} in all ${after.length} ticks of ${seeds.length} fights`,
            );
            return true;
        }
        const [seed = 0, tick = 0] = (after[parting] ?? '').split(' ').map(Number);
        console.log(`Not the same as ${commit}: fight ${seed} parts at tick ${tick}, where`);
        const [old, own] = (
            await Promise.all([run(then, [seed], tick), run(now, [seed], tick)])
        ).map((out) => JSON.parse(out) as unknown);
        const { path, was, is } = findDifference(old, own) ?? { path: '?', was: '?', is: '?' };
        console.log(
            `${path} was ${JSON.stringify(was)}\n${' '.repeat(path.length)} is  ${JSON.stringify(is)}`,
        );
        return false;
    } finally {
        rmSync(place, { recursive: true });
    }
}

if (values.play !== undefined) {
    const shown = values.show === undefined ? undefined : Number(values.show);
    await play(values.play, values.seeds.split(',').map(Number), shown);
} else {
    const [commit = 'main'] = positionals;
    const fights = Number(values.fights);
    if (!Number.isInteger(fights) || fights < 1) {
        console.error(`--fights takes a whole number from 1, not ${values.fights}`);
        process.exitCode = 1;
    } else if (!hasChanged(commit)) {
        console.error(`Nothing in src differs from ${commit}, so name the commit to compare with`);
        process.exitCode = 1;
    } else process.exitCode = (await compare(commit, fights)) ? 0 : 1;
}
