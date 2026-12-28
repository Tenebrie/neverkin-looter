// What hits take from someone in each kind of clothes, so that the shields can be compared, see "Surviving" in `docs/stats.md`.
// Usage: npm run shields -- [--level 1]
//
// Everyone stands still, wears a whole outfit without a weapon and has no other affixes than those named, each with the
// middle of what it can roll at that level. Statuses are left out, and so is what classes do to protect themselves, such
// as the Dancer's ribbons, which take a quarter off everything while she wears all six.
import { parseArgs } from 'node:util';
import type { affixes } from '../src/content/allAffixes.ts';
import { outfits } from '../src/content/allOutfits.ts';
import { content } from '../src/content/gameContent.ts';
import { getMaxHealth } from '../src/sim/actorStats.ts';
import { getAffixDef, getRollRange } from '../src/sim/affixes.ts';
import { TICK_RATE } from '../src/sim/config.ts';
import { getActorDef } from '../src/sim/content.ts';
import { changeBarrier, defend, getSettledBarrier, recover } from '../src/sim/defences.ts';
import { HIGHER_LEVELS } from '../src/content/defineHigherBase.ts';
import { getExperienceAt } from '../src/sim/levels.ts';
import type { Item } from '../src/sim/items.ts';
import { fitsSlot, getItemDef } from '../src/sim/items.ts';
import { getPowerFactor } from '../src/sim/powerCurve.ts';
import type { DamageMix } from '../src/sim/stats.ts';
import type { World } from '../src/sim/world.ts';
import { createWorld, spawnActor } from '../src/sim/world.ts';

const { values } = parseArgs({ options: { level: { type: 'string', default: '1' } } });
const LEVEL = Number(values.level);
/** One with two legs. */
const WEARER = 'dancer';

type AffixId = keyof typeof affixes;
/** What each outfit of the first levels becomes later on. */
const FOLLOWERS = {
    dredgersOutfit: 'diversOutfit',
    couriersOutfit: 'stormchasersOutfit',
    lineworkersOutfit: 'weldersOutfit',
} as const satisfies Partial<Record<keyof typeof outfits, keyof typeof outfits>>;

interface Wearing {
    outfit?: keyof typeof FOLLOWERS;
    /** By the slot of the piece that has them. */
    affixes?: Readonly<Record<string, readonly AffixId[]>>;
}

const resisting = ['padded', 'cushioned'] as const;
const CASES: Readonly<Record<string, Wearing>> = {
    'nothing worn': {},
    'armor (Dredger’s)': { outfit: 'dredgersOutfit' },
    '+ 2 Sturdy': {
        outfit: 'dredgersOutfit',
        affixes: { torso: ['sturdy'], legs: ['sturdy'] },
    },
    '+ 2 Padded': {
        outfit: 'dredgersOutfit',
        affixes: { torso: ['padded'], legs: ['padded'] },
    },
    '+ Padded, Stubborn': {
        outfit: 'dredgersOutfit',
        affixes: { torso: ['padded'], legs: ['stubborn'] },
    },
    '+ 4 Padded': {
        outfit: 'dredgersOutfit',
        affixes: { torso: ['padded'], legs: ['padded'], hands: ['padded'], head: ['padded'] },
    },
    '+ 4 Padded, 2 Stubborn': {
        outfit: 'dredgersOutfit',
        affixes: {
            ...{ torso: ['padded', 'stubborn'], legs: ['padded', 'stubborn'] },
            ...{ hands: ['padded'], head: ['padded'] },
        },
    },
    '+ 2 Healthy': {
        outfit: 'dredgersOutfit',
        affixes: { torso: ['healthy'], head: ['healthy'] },
    },
    'evasion (Courier’s)': { outfit: 'couriersOutfit' },
    '+ Nimble': { outfit: 'couriersOutfit', affixes: { feet: ['nimble'] } },
    '+ Springy': { outfit: 'couriersOutfit', affixes: { feet: ['springy'] } },
    '+ Unbothered': { outfit: 'couriersOutfit', affixes: { hands: ['unbothered'] } },
    '+ 2 Slippery': {
        outfit: 'couriersOutfit',
        affixes: { torso: ['slippery'], legs: ['slippery'] },
    },
    '+ Nimble, 2 Slippery': {
        outfit: 'couriersOutfit',
        affixes: { feet: ['nimble'], torso: ['slippery'], legs: ['slippery'] },
    },
    'barrier (Lineworker’s)': { outfit: 'lineworkersOutfit' },
    '+ 2 Humming': {
        outfit: 'lineworkersOutfit',
        affixes: { torso: ['humming'], legs: ['humming'] },
    },
    '+ Sealed': { outfit: 'lineworkersOutfit', affixes: { torso: ['sealed'] } },
    '+ Sealed, 2 Humming': {
        outfit: 'lineworkersOutfit',
        affixes: { torso: ['sealed', 'humming'], legs: ['humming'] },
    },
};

interface Hit {
    amount: number;
    types: DamageMix;
    /** In seconds. */
    at: number;
}

const KINETIC: DamageMix = { kinetic: 1 };
const PHYSICAL: DamageMix = { physical: 1 };

const repeat = (amount: number, types: DamageMix, count = 1, seconds = 0): Hit[] =>
    Array.from({ length: count }, (_, index) => ({ amount, types, at: index * seconds }));

const ATTACKS: Readonly<Record<string, readonly Hit[]>> = {
    'smash of 40': repeat(40, KINETIC),
    'can of 18': repeat(18, KINETIC),
    '10 bites of 4 in 5 s': repeat(4, PHYSICAL, 10, 0.5),
    '3 smashes in 6 s': repeat(40, KINETIC, 3, 3),
    // Rats first, as they so often are.
    '6 nips of 2, a smash': [...repeat(2, PHYSICAL, 6, 0.3), { amount: 40, types: KINETIC, at: 2 }],
};

/** Not in the mean, as nobody survives that without healing: a pack and what leads it, for half a minute. */
const LONG_FIGHT = [...repeat(3, PHYSICAL, 40, 0.75), ...repeat(18, KINETIC, 6, 5)];
const LONG = '30 s of bites and cans';

function dress(world: World, { outfit, affixes: wanted = {} }: Wearing, types: DamageMix) {
    const actor = spawnActor(world, content, WEARER, { x: 0, y: 0 });
    const worn: Record<string, Item> = {};
    const { slots = [] } = getActorDef(content, actor).body ?? {};
    const wears = outfit && (LEVEL < HIGHER_LEVELS.from ? outfit : FOLLOWERS[outfit]);
    for (const kind of wears ? outfits[wears].kinds : []) {
        const def = getItemDef(content, kind);
        const slot = slots.find((one) => fitsSlot(def, one));
        // Such as what is made for four legs.
        if (!slot) continue;
        const [wornOn = ''] = [def.wornOn].flat();
        worn[slot.name] = {
            ...{ id: world.nextId++, kind, level: LEVEL },
            affixes: (wanted[wornOn] ?? []).map((asked) => {
                // Whoever stacks a resistance has the one that helps here.
                const isResisting = (resisting as readonly string[]).includes(asked);
                const id = isResisting ? (types.physical ? 'padded' : 'cushioned') : asked;
                const affix = getAffixDef(content, id);
                if (!(wornOn in affix.rollsOn))
                    throw new Error(`${affix.name} doesn’t roll on ${kind}`);
                const { min, max } = getRollRange(affix, LEVEL) ?? { min: 0, max: 0 };
                return { id, value: Math.round((min + max) / 2) };
            }),
        };
    }
    actor.inventory = { bag: [], worn };
    actor.experience = getExperienceAt(content.levels, LEVEL);
    actor.health = getMaxHealth(content, actor);
    // As before any fight that starts well.
    changeBarrier(actor, getSettledBarrier(content, actor));
    return actor;
}

/** The health that an attack takes, which may be more than there is. */
function suffer(wearing: Wearing, hits: readonly Hit[]): number {
    const world = createWorld(1);
    // The largest hit says which resistance fits.
    const largest = hits.toSorted((one, other) => other.amount - one.amount)[0];
    const actor = dress(world, wearing, largest?.types ?? PHYSICAL);
    const last = Math.max(...hits.map(({ at }) => at)) * TICK_RATE;
    let lost = 0;
    for (let tick = 0; tick <= last; tick++, world.tick++) {
        recover(content, world, actor);
        for (const { amount, types, at } of hits) {
            if (Math.round(at * TICK_RATE) !== tick) continue;
            const hit = defend(content, world, actor, amount * getPowerFactor(LEVEL), types);
            lost += hit.dealt - hit.shielded;
        }
    }
    return lost;
}

/** The mean of the shares of their health that the attacks take. */
const MEAN = 'mean share';
const width = Math.max(...Object.keys(CASES).map((name) => name.length));
console.log(`The health that attacks take at level ${LEVEL}, where amounts have grown with it.`);
console.log(
    `Smashes and cans are kinetic, bites and nips physical, and Padded stands for the one that fits.\n`,
);
console.log(`${''.padEnd(width)}  health  ${Object.keys(ATTACKS).join('  ')}  ${MEAN}  ${LONG}`);
for (const [name, wearing] of Object.entries(CASES)) {
    const health = getMaxHealth(content, dress(createWorld(1), wearing, {}));
    const cells = Object.entries(ATTACKS).map(([title, attack]) =>
        suffer(wearing, attack).toFixed(0).padStart(title.length),
    );
    const shares = Object.values(ATTACKS).map((attack) => suffer(wearing, attack) / health);
    const all = `${((shares.reduce((sum, one) => sum + one, 0) / shares.length) * 100).toFixed(0)}%`;
    console.log(
        `${name.padEnd(width)}  ${health.toFixed(0).padStart(6)}  ${cells.join('  ')}  ${all.padStart(MEAN.length)}  ${suffer(wearing, LONG_FIGHT).toFixed(0).padStart(LONG.length)}`,
    );
}
