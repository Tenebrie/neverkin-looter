// Measures what players deal, wear and survive at each level, for the number workshop to show.
// Usage: npm run numbers -- [--lives <number, default 24>] [--fighting <number, default 8>] [--start | --builds | --unarmed | --gear]
//
// `--start` only prints level 1, in seconds: every pair of a builder and a spender that a class has, with its
// starting gear. For trying numbers out.
// `--builds` only prints levels 5 and 10, in seconds: every weapon with every such pair, in a whole outfit for
// attack damage and in one for spell power, without affixes.
// `--unarmed` only prints levels 8, 12 and 20, in seconds: bare hands next to every weapon, all in the whole outfit
// that is for fighting without one. For what its implicits give.
// `--gear` measures what each affix, base and type of damage is worth at level 10 instead, for `measuredGear.json`.
//
// Writes `src/numberWorkshop/measured.json`, which the page at /numbers draws next to the curve that the
// game should follow. The same code always measures the same, so what changes in the file has changed in the
// game. Takes about three quarters of a minute on all but two of the processor's cores.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, resolve } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { outfits } from '../src/content/allOutfits.ts';
import { content as gameContent } from '../src/content/gameContent.ts';
import type { EnemyCount } from '../src/numberWorkshop/expectedCurve.ts';
import { BUILD_NAMES, getExpectedDamage } from '../src/numberWorkshop/expectedCurve.ts';
import type {
    GearMeasurements,
    MeasuredAt,
    MeasuredMonster,
    MeasuredRift,
    MeasuredStart,
    Measurements,
} from '../src/numberWorkshop/measurements.ts';
import { chooseBuilds } from '../src/numberWorkshop/measuring/chooseBuilds.ts';
import type { GearedLife } from '../src/numberWorkshop/measuring/gearedLife.ts';
import { TRIED_LEVEL } from '../src/numberWorkshop/measuring/gearedLife.ts';
import type { BuildSetup } from '../src/numberWorkshop/measuring/measureBuild.ts';
import { measureBuild } from '../src/numberWorkshop/measuring/measureBuild.ts';
import { summariseArms } from '../src/numberWorkshop/measuring/measureArms.ts';
import { summariseAffixes } from '../src/numberWorkshop/measuring/measureAffixes.ts';
import type { GearedLifeSetup } from '../src/numberWorkshop/measuring/measureGear.ts';
import { measureGearedLife, summariseTypes } from '../src/numberWorkshop/measuring/measureGear.ts';
import { summariseItems, summarisePlaces } from '../src/numberWorkshop/measuring/measureItems.ts';
import type { LifeAtLevel, LifeSetup } from '../src/numberWorkshop/measuring/measureLife.ts';
import { HIGHEST_LEVEL, measureLife } from '../src/numberWorkshop/measuring/measureLife.ts';
import { measureStart } from '../src/numberWorkshop/measuring/measureStart.ts';
import { measureMonster } from '../src/numberWorkshop/measuring/monsterWorth.ts';
import {
    countsForNothing,
    createPlainContent,
} from '../src/numberWorkshop/measuring/plainContent.ts';
import type { RiftSurvey } from '../src/numberWorkshop/measuring/riftHaul.ts';
import { rollHaul, surveyRift } from '../src/numberWorkshop/measuring/riftHaul.ts';
import { summariseLives } from '../src/numberWorkshop/measuring/summary.ts';
import type { Rarity } from '../src/sim/affixes.ts';
import { getRarity, isUnique, RARITIES } from '../src/sim/affixes.ts';
import type { Content } from '../src/sim/content.ts';
import type { ItemDef } from '../src/sim/items.ts';
import { getDropWeight, getItemDef } from '../src/sim/items.ts';
import { getHighestLevel } from '../src/sim/levels.ts';
import { HIGHEST_ITEM_LEVEL } from '../src/sim/monsterDrops.ts';
import type { SkillName } from '../src/sim/names.ts';
import { createRng } from '../src/sim/rng.ts';
import type { Host } from '../src/sim/simulation.ts';
import { createWorld, spawnActor } from '../src/sim/world.ts';

const ROOT = resolve(import.meta.dirname, '..');
const FILE = join(ROOT, 'src/numberWorkshop/measured.json');
const GEAR_FILE = join(ROOT, 'src/numberWorkshop/measuredGear.json');
const RIFTS = 60;

const host: Host = {
    settle: () => setImmediate(),
    onError(error) {
        throw error;
    },
    onDisagreement(disagreement) {
        throw new Error(`Unexpected disagreement: ${JSON.stringify(disagreement)}`);
    },
};
const content: Content = createPlainContent(gameContent, HIGHEST_LEVEL + 1);

const CLASSES = Object.keys(gameContent.classes);

interface Basics {
    builder: SkillName;
    spender: SkillName;
}

type Job =
    | ({ type: 'life' } & LifeSetup)
    | ({ type: 'gearedLife' } & GearedLifeSetup)
    | { type: 'start'; kind: string; basics?: Basics }
    | ({ type: 'build'; basics: Basics } & BuildSetup)
    | { type: 'monster'; kind: string };

/**
 * The basic skills of those who want attack damage, or both powers, and of those who want spell power. The ones that a class
 * starts with suit whoever has none here. `--builds` shows what every pair comes to.
 */
const FITTING_BASICS: Readonly<Record<string, { attack: Basics; spell?: Basics }>> = {
    warden: { attack: { builder: 'aerialSlam', spender: 'guardiansFury' } },
    hexdealer: { attack: { builder: 'fabulousDraw', spender: 'fiftyTwoPickup' } },
    dancer: {
        attack: { builder: 'ribbonLash', spender: 'heartstrings' },
        spell: { builder: 'chasse', spender: 'fanDance' },
    },
};

/** The game with the class starting with the basic skills that suit what someone wants. */
function withFittingBasics({ kind, build }: Pick<LifeSetup, 'kind' | 'build'>): Content {
    const basics = FITTING_BASICS[kind]?.[build === 'spell' ? 'spell' : 'attack'];
    return basics ? withBasics(kind, basics) : content;
}

const runJob = (job: Job) => {
    const surveys = workerData as RiftSurvey[][];
    if (job.type === 'life') return measureLife(withFittingBasics(job), job, surveys, host);
    if (job.type === 'gearedLife')
        return measureGearedLife(withFittingBasics(job), job, surveys, host);
    if (job.type === 'start')
        return measureStart(
            job.basics ? withBasics(job.kind, job.basics) : content,
            job.kind,
            host,
        );
    if (job.type === 'build') return measureBuild(withBasics(job.kind, job.basics), job, host);
    return measureMonster(content, job.kind, 1, host);
};

/** Shares the jobs out between processor cores, and returns what they came to in the same order. */
function runAll(jobs: readonly Job[], surveys: readonly RiftSurvey[][]): Promise<unknown[]> {
    const results: unknown[] = [];
    let next = 0;
    let done = 0;
    const { promise, resolve, reject } = Promise.withResolvers<unknown[]>();
    const workers = Array.from(
        { length: Math.min(jobs.length, Math.max(1, availableParallelism() - 2)) },
        () => new Worker(new URL(import.meta.url), { workerData: surveys }),
    );
    const stop = () => void Promise.all(workers.map((worker) => worker.terminate()));
    for (const worker of workers) {
        let current = 0;
        const giveNext = () => {
            current = next++;
            if (current < jobs.length) worker.postMessage(jobs[current]);
        };
        worker.on('message', (result) => {
            results[current] = result;
            if (++done === jobs.length) {
                stop();
                resolve(results);
            } else giveNext();
        });
        worker.on('error', (error) => {
            stop();
            reject(error);
        });
        giveNext();
    }
    return promise;
}

async function measureRifts(): Promise<{ surveys: RiftSurvey[][]; rifts: MeasuredRift[] }> {
    const finder = spawnActor(createWorld(1), content, 'player', { x: 0, y: 0 });
    const surveys: RiftSurvey[][] = [];
    const rifts: MeasuredRift[] = [];
    for (let level = 1; level <= HIGHEST_ITEM_LEVEL; level++) {
        const here: RiftSurvey[] = [];
        for (let seed = 0; seed < RIFTS; seed++)
            here.push(await surveyRift(content, level, seed, host));
        surveys.push(here);
        const rng = createRng(level);
        const found = here.flatMap((survey) => rollHaul(content, survey, level, finder, rng));
        const gear = found.filter(({ kind }) => !getItemDef(content, kind).memento);
        const rarities = Object.keys(RARITIES) as Rarity[];
        rifts.push({
            level,
            monsters: here.reduce((sum, { monsters }) => sum + monsters, 0) / RIFTS,
            experience: here.reduce((sum, { experience }) => sum + experience, 0) / RIFTS,
            items: Object.fromEntries(
                rarities.map((rarity) => [
                    rarity,
                    gear.filter((item) => getRarity(item) === rarity).length / RIFTS,
                ]),
            ) as Record<Rarity, number>,
            uniques: gear.filter(({ kind }) => isUnique(getItemDef(content, kind))).length / RIFTS,
            mementos: (found.length - gear.length) / RIFTS,
        });
    }
    return { surveys, rifts };
}

/** Everything that something wrote about is on one line, so that a change shows as the lines it is about. */
function format(value: unknown, indent = ''): string {
    const deeper = `${indent}    `;
    const isRow = (one: unknown) =>
        typeof one !== 'object' ||
        one === null ||
        (['level', 'gains', 'usedBy', 'heldBy', 'ranks'].some((name) => name in one) &&
            !('levels' in one || 'affixes' in one));
    if (Array.isArray(value) && value.every((one) => typeof one !== 'object'))
        return JSON.stringify(value);
    if (Array.isArray(value))
        return `[\n${value.map((one) => deeper + (isRow(one) ? JSON.stringify(one) : format(one, deeper))).join(',\n')}\n${indent}]`;
    if (typeof value !== 'object' || value === null) return JSON.stringify(value);
    const lines = Object.entries(value).map(
        ([name, one]) => `${deeper}${JSON.stringify(name)}: ${format(one, deeper)}`,
    );
    return `{\n${lines.join(',\n')}\n${indent}}`;
}

/** Three digits that count are enough to read, and more would only change all the time. */
const round = (_: string, value: unknown) =>
    typeof value === 'number' && !Number.isInteger(value) ? Number(value.toPrecision(3)) : value;

/** A class that starts with other basic skills than usual. */
function withBasics(kind: string, { builder, spender }: Basics): Content {
    const def = content.classes?.[kind];
    if (!def) throw new Error(`No class ${kind}`);
    const others = def.skills.filter((skill) => skill !== builder && skill !== spender);
    const opensAt = { ...def.opensAt, [builder]: 1, [spender]: 1 };
    const changed = { ...def, opensAt, skills: [builder, ...others], secondary: spender };
    return { ...content, classes: { ...content.classes, [kind]: changed } };
}

/** Every pair of a builder and a spender that a class can have. */
function listPairs(kind: string): Basics[] {
    const def = content.classes?.[kind];
    if (!def) return [];
    const all = [...new Set([...def.skills, ...(def.secondary ? [def.secondary] : [])])];
    const [builders, spenders] = ['basic', 'secondary'].map((category) =>
        all.filter((skill) => content.skills[skill]?.category === category),
    );
    return (builders ?? []).flatMap((builder) =>
        (spenders ?? []).map((spender) => ({ builder, spender })),
    );
}

/** Whole outfits, one for each power, by the level where they begin. */
const OUTFITS = [
    { level: 5, attack: outfits.bartendersOutfit, spell: outfits.galaOutfit },
    { level: 10, attack: outfits.tidewardensOutfit, spell: outfits.stargazersOutfit },
] as const;

/** Prints what each weapon comes to with each pair of basic skills, next to what it should. */
async function printBuilds() {
    const jobs = OUTFITS.flatMap(({ level, ...worn }) =>
        CLASSES.flatMap((kind) =>
            Object.entries(gameContent.items).flatMap(([weapon, def]: [string, ItemDef]) =>
                def.weapon && getDropWeight(def, level) > 0
                    ? listPairs(kind).flatMap((basics) =>
                          (['attack', 'spell'] as const).map((power) => ({
                              ...{ type: 'build' as const, kind, level, weapon, basics, power },
                              clothes: worn[power].kinds,
                          })),
                      )
                    : [],
            ),
        ),
    );
    const results = (await runAll(jobs, [])) as Awaited<ReturnType<typeof measureBuild>>[];
    const all = jobs.flatMap((job, index) => {
        const damage = results[index];
        return damage ? [{ ...job, damage }] : [];
    });
    const groups = Map.groupBy(all, ({ level, kind }) => `${kind} at level ${level}`);
    for (const [title, group] of groups) {
        const pairs = [
            ...Map.groupBy(group, ({ basics }) => `${basics.builder} ${basics.spender}`).keys(),
        ];
        console.log(`\n${title}: ${pairs.map((pair, index) => `${index + 1} ${pair}`).join(', ')}`);
        for (const [weapon, own] of Map.groupBy(group, (one) => one.weapon)) {
            const cells = pairs.map((pair) =>
                (['attack', 'spell'] as const)
                    .map((power) => {
                        const one = own.find(
                            ({ basics, power: its }) =>
                                its === power && `${basics.builder} ${basics.spender}` === pair,
                        );
                        if (!one) return '    -        ';
                        const [alone, crowd] = ([1, 5] as const).map((enemies) =>
                            (one.damage[enemies] / getExpectedDamage(enemies, one.level)).toFixed(
                                2,
                            ),
                        );
                        return ` ${alone}/${crowd}`;
                    })
                    .join(' '),
            );
            console.log(`${weapon.padEnd(20)}${cells.join('  |')}`);
        }
    }
    console.log(
        '\nTimes the curve, to one enemy/to five. First in clothes for attack damage, then for spell power.',
    );
}

/** Prints what bare hands come to next to every weapon, each with the pair of basic skills that suits it best. */
async function printUnarmed() {
    const { kinds } = outfits.weldersOutfit;
    const listWeapons = (level: number) =>
        Object.entries<ItemDef>(gameContent.items).flatMap(([kind, def]) =>
            def.weapon && getDropWeight(def, level) > 0 ? [kind] : [],
        );
    /** What someone wears besides, which leaves out the implicits of the outfit if it has no pieces. */
    const ways = (level: number) => [
        { name: 'bare hands', clothes: kinds },
        { name: 'without the outfit', clothes: [] },
        ...listWeapons(level).map((weapon) => ({ name: weapon, weapon, clothes: kinds })),
    ];
    const jobs = [8, 12, 20].flatMap((level) =>
        CLASSES.flatMap((kind) =>
            ways(level).flatMap((way) =>
                listPairs(kind).map((basics) => ({
                    ...{ type: 'build' as const, kind, level, basics },
                    ...way,
                })),
            ),
        ),
    );
    const results = (await runAll(jobs, [])) as Awaited<ReturnType<typeof measureBuild>>[];
    const all = jobs.flatMap((job, index) => {
        const damage = results[index];
        return damage ? [{ ...job, damage }] : [];
    });
    for (const [title, group] of Map.groupBy(all, ({ level, kind }) => `${kind} at ${level}`)) {
        console.log(`\n${title}`);
        const best = [...Map.groupBy(group, ({ name }) => name)].map(([name, own]) => {
            const [one, five] = ([1, 5] as const).map((enemies) =>
                Math.max(...own.map(({ damage }) => damage[enemies])),
            );
            return { name, one: one ?? 0, five: five ?? 0 };
        });
        for (const { name, one, five } of best.toSorted((a, b) => b.one - a.one))
            console.log(
                `${name.padEnd(22)}${one.toFixed(0).padStart(6)}${five.toFixed(0).padStart(6)}`,
            );
    }
    console.log(
        '\nDamage per second to one enemy and to five, with the pair of basic skills that suits each best.',
    );
}

/** Prints what each pair of basic skills deals at level 1, next to what it should. */
async function printStart() {
    const jobs = CLASSES.flatMap((kind) =>
        listPairs(kind).map((basics) => ({ type: 'start' as const, kind, basics })),
    );
    const results = (await runAll(jobs, [])) as MeasuredStart[];
    results.forEach(({ damage, building, secondsToDie }, index) => {
        const { kind, basics } = jobs[index]!;
        const show = (enemies: EnemyCount) => {
            const { builder, spender, both } = damage[enemies];
            const share = both.average / getExpectedDamage(enemies, 1);
            const numbers = [builder, spender, both.average, both.bestSecond, both.bestFive];
            return `${numbers.map((one) => one.toFixed(0).padStart(5)).join('')} ${share.toFixed(2)}x`;
        };
        const name = `${kind}: ${basics.builder}, ${basics.spender}`;
        console.log(
            `${name.padEnd(42)} one${show(1)} | five${show(5)} | builds ${Math.round(building * 100)}%, dies in ${secondsToDie.toFixed(1)} s`,
        );
    });
    console.log('Damage per second: builder, spender, both in turns, their best second, best 5 s.');
}

const git = (...args: string[]) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });

const describeNow = (): MeasuredAt => ({
    on: new Date().toISOString().slice(0, 10),
    commit: git('rev-parse', '--short', 'HEAD').trim(),
    changed: git('status', '--porcelain', 'src/sim', 'src/content') !== '',
});

const write = (file: string, measurements: Measurements | GearMeasurements) =>
    writeFileSync(file, `${format(JSON.parse(JSON.stringify(measurements, round)))}\n`);

const PLAYERS = CLASSES.flatMap((kind) => BUILD_NAMES.map((build) => ({ kind, build })));
/** Of each kind of player, how many live, and how many of them try everything. */
const [GEARED_LIVES, TRIALS] = [60, 3];

async function writeGear() {
    const started = performance.now();
    const { surveys } = await measureRifts();
    const jobs = PLAYERS.flatMap((who) =>
        Array.from({ length: GEARED_LIVES }, (_, index) => ({
            ...{ type: 'gearedLife' as const, ...who, seed: index + 1 },
            tries: index < TRIALS,
        })),
    ).sort((a, b) => Number(b.tries) - Number(a.tries));
    const lives = (await runAll(jobs, surveys)) as GearedLife[];
    write(GEAR_FILE, {
        measured: describeNow(),
        level: TRIED_LEVEL,
        lives: lives.length,
        trying: PLAYERS.length * TRIALS,
        affixes: summariseAffixes(content, lives),
        items: summariseItems(content, lives),
        places: summarisePlaces(lives),
        arms: summariseArms(lives),
        builds: chooseBuilds(lives),
        types: summariseTypes(lives),
    });
    console.log(
        `Measured what gear is worth in ${Math.round((performance.now() - started) / 1000)} s: ${GEAR_FILE}`,
    );
}

async function main() {
    const { values } = parseArgs({
        options: {
            lives: { type: 'string', default: '24' },
            fighting: { type: 'string', default: '8' },
            start: { type: 'boolean', default: false },
            builds: { type: 'boolean', default: false },
            unarmed: { type: 'boolean', default: false },
            gear: { type: 'boolean', default: false },
        },
    });
    if (values.start) return printStart();
    if (values.builds) return printBuilds();
    if (values.unarmed) return printUnarmed();
    if (values.gear) return writeGear();
    const [geared, fighting] = [Number(values.lives), Number(values.fighting)];
    if (!(geared >= 1 && fighting >= 1 && fighting <= geared))
        throw new Error('--lives has to be at least as many as --fighting, and both at least 1');
    const started = performance.now();

    const { surveys, rifts } = await measureRifts();
    const monsters = Object.entries(gameContent.actors).filter(
        ([, def]) => def.team === 'monsters' && def.skills.length > 0,
    );
    const lives = PLAYERS.flatMap((who) =>
        Array.from({ length: geared }, (_, index) => ({
            ...{ type: 'life' as const, ...who, seed: index + 1 },
            fights: index < fighting,
        })),
    );
    // Those that take the longest first, so that no core is left with one at the end.
    const jobs: Job[] = [
        ...CLASSES.map((kind) => ({ type: 'start' as const, kind })),
        ...lives.toSorted((a, b) => Number(b.fights) - Number(a.fights)),
        ...monsters.map(([kind]) => ({ type: 'monster' as const, kind })),
    ];
    const results = await runAll(jobs, surveys);
    const resultsOf = <T>(isIt: (job: Job) => boolean) =>
        results.filter((_, index) => isIt(jobs[index]!)) as T[];

    const measurements: Measurements = {
        measured: describeNow(),
        lives: { geared, fighting },
        today: {
            riftLevel: HIGHEST_ITEM_LEVEL,
            playerLevel: getHighestLevel(gameContent.levels),
            thresholds: gameContent.levels.thresholds,
        },
        starts: resultsOf<MeasuredStart>(({ type }) => type === 'start'),
        players: PLAYERS.map(({ kind, build }) =>
            summariseLives(
                { kind, build },
                resultsOf<LifeAtLevel[]>(
                    (job) => job.type === 'life' && job.kind === kind && job.build === build,
                ),
            ),
        ),
        rifts,
        monsters: resultsOf<MeasuredMonster>(({ type }) => type === 'monster'),
        notCounted: Object.values(content.affixes ?? {})
            .filter((affix) => !affix.shelved && countsForNothing(affix))
            .map(({ name }) => name),
    };
    write(FILE, measurements);
    const seconds = Math.round((performance.now() - started) / 1000);
    console.log(`Measured ${jobs.length} players and monsters in ${seconds} s: ${FILE}`);
    console.log(
        'See it at /numbers while the game runs, or with `numberworkshop` in its terminal.',
    );
}

if (isMainThread) await main();
else
    parentPort?.on('message', (job: Job) => {
        void runJob(job).then((result) => parentPort?.postMessage(result));
    });
