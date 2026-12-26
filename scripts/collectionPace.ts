// How many rifts it takes to fill the collection, and what some class can never find. Everything that drops is
// handed in, by someone who plays alone and with one character only.
// Usage: npm run collection:pace -- [--runs <number, default 100>] [--rifts <number of each level, default 12>]
//
// They open every level of a tier once, and then the highest over and over. What shops and the gambler sell isn't
// counted. Takes about a minute.
import { parseArgs } from 'node:util';
import { setImmediate } from 'node:timers/promises';
import { content } from '../src/content/gameContent.ts';
import type { RiftSurvey } from '../src/numberWorkshop/measuring/riftHaul.ts';
import { rollHaul, surveyRift } from '../src/numberWorkshop/measuring/riftHaul.ts';
import { isUnique } from '../src/sim/affixes.ts';
import type { Collection } from '../src/sim/collection.ts';
import { getTierProgress, listCollected } from '../src/sim/collection.ts';
import { getItemDef } from '../src/sim/items.ts';
import { createRng, getNextFloat } from '../src/sim/rng.ts';
import type { ActorIdentity } from '../src/sim/world.ts';

const { values } = parseArgs({
    options: {
        runs: { type: 'string', default: '100' },
        rifts: { type: 'string', default: '12' },
    },
});
const RUNS = Number(values.runs);
const SHARES = [0.5, 0.9, 1];
/** Nobody plays more than this, and what hasn't dropped by then never will. */
const MOST_RIFTS = 3000;

const host = {
    settle: () => setImmediate(),
    onError(error: unknown) {
        throw error;
    },
    onDisagreement() {},
};

const average = (all: readonly number[]) => all.reduce((sum, one) => sum + one, 0) / all.length;

const surveys = new Map<number, RiftSurvey[]>();
for (let level = 1; level <= content.rift.levels.highest; level++) {
    const its: RiftSurvey[] = [];
    for (let seed = 1; seed <= Number(values.rifts); seed++)
        its.push(await surveyRift(content, level, seed, host));
    surveys.set(level, its);
    const drops = its.map((one) => one.drops.length);
    console.log(`Level ${level}: ${Math.round(average(drops))} things to loot`);
}

const people: Readonly<Record<string, ActorIdentity>> = {
    'Sentinel, a cervitaur': { kind: 'sentinel', body: 'cervitaur' },
    'Dancer, a human': { kind: 'dancer', body: 'human' },
};
/** The one that so large a share of them is at or below. */
const atShare = (all: readonly number[], share: number) =>
    [...all].sort((a, b) => a - b)[Math.min(all.length - 1, Math.floor(all.length * share))] ?? 0;

for (const [name, who] of Object.entries(people)) {
    console.log(`\n${name}`);
    const found = new Map<string, number>();
    let hauls = 0;
    let items = 0;
    for (const tier of content.collection.tiers) {
        const needed = SHARES.map((): number[] => []);
        const last: number[] = [];
        for (let run = 1; run <= RUNS; run++) {
            const rng = createRng(run * 7919 + tier.from);
            let collection: Collection = { kinds: [], rewarded: [] };
            let reached = 0;
            for (let rifts = 1; reached < SHARES.length && rifts <= MOST_RIFTS; rifts++) {
                const level = Math.min(tier.to, tier.from + rifts - 1);
                const its = surveys.get(level) ?? [];
                const survey = its[Math.floor(getNextFloat(rng) * its.length)];
                if (!survey) throw new Error('No rift');
                const kinds = new Set(collection.kinds);
                for (const { kind } of rollHaul(content, survey, level, who, rng)) {
                    kinds.add(kind);
                    found.set(kind, (found.get(kind) ?? 0) + 1);
                    items++;
                }
                hauls++;
                collection = { kinds: [...kinds], rewarded: [] };
                const { have, all } = getTierProgress(content, collection, tier);
                while (reached < SHARES.length && have / all >= (SHARES[reached] ?? 2))
                    needed[reached++]?.push(rifts);
            }
            last.push(reached);
        }
        const texts = SHARES.map(
            (share, index) =>
                `${share * 100}% after ${average(needed[index] ?? []).toFixed(1)} rifts (1 of 10 needs ${atShare(needed[index] ?? [], 0.9)} or more)`,
        );
        const unfinished = last.filter((reached) => reached < SHARES.length).length;
        console.log(`  Rifts ${tier.from}–${tier.to}: ${texts.join(', ')}`);
        if (unfinished > 0) console.log(`    ${unfinished} of ${RUNS} never finished it`);
    }
    const kinds = listCollected(content);
    const never = kinds.filter((kind) => !found.has(kind));
    console.log(`  ${(items / hauls).toFixed(1)} items a rift, over ${hauls} rifts`);
    console.log(`  Never found: ${never.join(', ') || 'nothing'}`);
    const uniques = kinds.filter((kind) => isUnique(getItemDef(content, kind)));
    const each = uniques.map(
        (kind) => `${kind} ${found.has(kind) ? Math.round(hauls / (found.get(kind) ?? 1)) : '-'}`,
    );
    console.log(`  Rifts for each unique: ${each.join(', ')}`);
}
