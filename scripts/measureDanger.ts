// Measures how dangerous rifts are: simulated players clear them, and everything that hurts them is counted.
// Usage: npm run danger -- [--rifts 1,3,5,8,10] [--hard 5,10] [--runs <number, default 3>] [--notices 0.9]
//                          [--workers <number, default 4>] [--alone | --pairs] [--skills]
//                          [--outfits diversOutfit,weldersOutfit]
//
// Each run is another rift with another build. `--notices` is how often the players see a warning in time to get out,
// see `Attention`. The default fits the recording that `docs/balance.md` tells about. `--skills` also prints
// what each attack takes and how often it is used. With `--outfits`, everyone wears each of these in turn over all of their
// slots, with the affixes of what they had there.
import { setImmediate } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { outfits } from '../src/content/allOutfits.ts';
import type { Outfit } from '../src/content/defineOutfit.ts';
import { content as gameContent } from '../src/content/gameContent.ts';
import { BUILD_NAMES } from '../src/numberWorkshop/expectedCurve.ts';
import { createPlainContent } from '../src/numberWorkshop/measuring/plainContent.ts';
import type {
    DangerSetup,
    RiftDanger,
    SufferedHit,
} from '../src/numberWorkshop/measuring/riftDanger.ts';
import { measureRiftDanger } from '../src/numberWorkshop/measuring/riftDanger.ts';
import type { RiftSurvey } from '../src/numberWorkshop/measuring/riftHaul.ts';
import { surveyRift } from '../src/numberWorkshop/measuring/riftHaul.ts';
import type { Host } from '../src/sim/simulation.ts';

const { values } = parseArgs({
    options: {
        rifts: { type: 'string', default: '1,3,5,8,10' },
        hard: { type: 'string', default: '5,10' },
        runs: { type: 'string', default: '3' },
        notices: { type: 'string', default: '0.9' },
        workers: { type: 'string', default: '4' },
        alone: { type: 'boolean', default: false },
        pairs: { type: 'boolean', default: false },
        skills: { type: 'boolean', default: false },
        outfits: { type: 'string', default: '' },
    },
});

/** How many rifts of each level the gear of the players may come from. */
const SURVEYS = 6;
const HIGHEST = 10;
const host: Host = {
    settle: () => setImmediate(),
    onError(error) {
        throw error;
    },
    onDisagreement(disagreement) {
        throw new Error(`Unexpected disagreement: ${JSON.stringify(disagreement)}`);
    },
};
const content = createPlainContent(gameContent, HIGHEST);
const CLASSES = Object.keys(gameContent.classes);

const toLevels = (list: string) => list.split(',').filter(Boolean).map(Number);
const percent = (share: number) => `${(share * 100).toFixed(share < 0.1 ? 1 : 0)}%`;
const mean = (list: readonly number[]) =>
    list.reduce((sum, one) => sum + one, 0) / Math.max(1, list.length);
const quantile = (list: readonly number[], share: number) =>
    list.toSorted((a, b) => a - b)[Math.min(list.length - 1, Math.floor(share * list.length))] ?? 0;

function listJobs(): DangerSetup[] {
    const notices = Number(values.notices);
    const attention = { notices, noticesSudden: notices * 0.4, reacts: [0.25, 0.55] as const };
    const groups = [
        ...(values.pairs ? [] : CLASSES.map((kind) => [kind])),
        ...(values.alone
            ? []
            : CLASSES.map((kind, index) => [kind, CLASSES[(index + 1) % CLASSES.length] ?? kind])),
    ];
    const rifts = [
        ...toLevels(values.rifts).map((rift) => ({ rift, difficulty: 'normal' })),
        ...toLevels(values.hard).map((rift) => ({ rift, difficulty: 'hard' })),
    ];
    const asked = values.outfits.split(',').filter(Boolean);
    const outfitted = asked.map((name) => {
        const outfit = (outfits as Record<string, Outfit<string> | undefined>)[name];
        if (!outfit) throw new Error(`No outfit is called ${name}`);
        return { clothes: outfit.kinds };
    });
    const wearing = outfitted.length > 0 ? outfitted : [{}];
    const places = rifts.flatMap((where) => wearing.map((worn) => ({ ...where, ...worn })));
    return places.flatMap((where) =>
        groups.flatMap((kinds, group) =>
            Array.from({ length: Number(values.runs) }, (_, run) => ({
                ...{ ...where, kinds, attention },
                // Another rift each, and the same ones whenever it is measured.
                seed: where.rift * 1000 + group * 100 + run + 1,
                build: BUILD_NAMES[run % BUILD_NAMES.length]!,
            })),
        ),
    );
}

function print(title: string, runs: readonly RiftDanger[]): void {
    const players = runs.flatMap((run) => run.players);
    const hits = players.flatMap((one) => one.hits);
    const minutes = players.reduce((sum, one) => sum + one.fightMinutes, 0);
    const warned = hits.filter((hit) => hit.isWarned).map(({ share }) => share);
    const others = hits.filter((hit) => !hit.isWarned).map(({ share }) => share);
    const tell = (list: readonly number[]) =>
        `${(list.length / players.length).toFixed(1).padStart(5)} hits ${percent(quantile(list, 0.5)).padStart(5)} mid ${percent(quantile(list, 0.9)).padStart(5)} p90 ${percent(Math.max(0, ...list)).padStart(5)} max`;
    const attacks = runs.reduce((sum, run) => sum + run.warnedAttacks, 0);
    const fights = runs.reduce(
        (sum, run) => sum + Math.max(...run.players.map((one) => one.fightMinutes)),
        0,
    );
    console.log(
        `${title.padEnd(40)} health ${mean(players.map((one) => one.maxHealth))
            .toFixed(0)
            .padStart(
                3,
            )} | warned ${tell(warned)} | other ${tell(others)} | ${(attacks / fights).toFixed(1).padStart(4)} warned/min | close ${mean(players.map((one) => one.closeCalls)).toFixed(2)} deaths ${mean(players.map((one) => one.deaths)).toFixed(2)} | full ${percent(mean(players.map((one) => one.atFullHealth)))} | takes ${(hits.reduce((sum, { share }) => sum + share, 0) / minutes).toFixed(2)}/min | ${mean(players.map((one) => one.minutes)).toFixed(1)} min, ${runs.filter((run) => run.isCleared).length}/${runs.length} cleared`,
    );
}

function printSkills(runs: readonly RiftDanger[]): void {
    const hits: SufferedHit[] = runs.flatMap((run) => run.players.flatMap((one) => one.hits));
    const groups = Map.groupBy(hits, ({ kind, skill }) => `${kind} ${skill}`);
    const uses = new Map<string, number>();
    for (const run of runs)
        for (const [skill, count] of Object.entries(run.attacks))
            uses.set(skill, (uses.get(skill) ?? 0) + count);
    for (const [name, group] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
        const shares = group.map(({ share }) => share);
        console.log(
            `  ${name.padEnd(34)} ${String(group.length).padStart(5)} hits, ${percent(quantile(shares, 0.5))} mid, ${percent(Math.max(...shares))} max, of ${uses.get(name.split(' ')[1] ?? '') ?? 0} uses`,
        );
    }
}

async function main(): Promise<void> {
    const jobs = listJobs();
    const surveys: RiftSurvey[][] = [];
    for (let level = 1; level < HIGHEST; level++) {
        const here: RiftSurvey[] = [];
        for (let seed = 0; seed < SURVEYS; seed++)
            here.push(await surveyRift(content, level, seed, host));
        surveys.push(here);
    }
    const results: RiftDanger[] = [];
    let next = 0;
    await Promise.all(
        Array.from({ length: Math.min(jobs.length, Number(values.workers)) }, async () => {
            const worker = new Worker(new URL(import.meta.url), { workerData: surveys });
            for (let index = next++; index < jobs.length; index = next++) {
                const { promise, resolve, reject } = Promise.withResolvers<RiftDanger>();
                worker.once('message', resolve);
                worker.once('error', reject);
                worker.postMessage(jobs[index]);
                results[index] = await promise;
                worker.removeAllListeners('error');
            }
            await worker.terminate();
        }),
    );
    const all = jobs.map((job, index) => ({ job, result: results[index]! }));
    const groups = Map.groupBy(all, ({ job }) =>
        [
            job.difficulty,
            job.rift,
            gameContent.items[job.clothes?.[0] as keyof typeof gameContent.items]?.outfit,
        ]
            .filter((part) => part !== undefined)
            .join(' '),
    );
    for (const [title, group] of groups) {
        for (const [kinds, runs] of Map.groupBy(group, ({ job }) => job.kinds.join('+')))
            print(
                `${title} ${kinds}`,
                runs.map(({ result }) => result),
            );
        print(
            `${title} everyone`,
            group.map(({ result }) => result),
        );
        if (values.skills) printSkills(group.map(({ result }) => result));
    }
}

if (isMainThread) await main();
else {
    const surveys = workerData as RiftSurvey[][];
    parentPort?.on('message', (job: DangerSetup) => {
        void measureRiftDanger(content, job, surveys, host).then((result) =>
            parentPort?.postMessage(result),
        );
    });
}
