// What hits take from someone in each kind of clothes, so that the shields can be compared, see "Surviving" in `docs/stats.md`.
// Usage: npm run shields -- [--level 1]
//
// Everyone stands still, wears a whole outfit without a weapon and has no other affixes than those named, each with the
// middle of what it can roll at that level. Statuses are left out.
import { parseArgs } from 'node:util';
import type { affixes } from '../src/content/allAffixes.ts';
import { outfits } from '../src/content/allOutfits.ts';
import { content } from '../src/content/gameContent.ts';
import { getMaxHealth } from '../src/sim/actorStats.ts';
import { getAffixDef, getRollRange } from '../src/sim/affixes.ts';
import { TICK_RATE } from '../src/sim/config.ts';
import { getActorDef } from '../src/sim/content.ts';
import { defend, recover } from '../src/sim/defences.ts';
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
interface Wearing {
    outfit?: keyof typeof outfits;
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
    'Courier’s': { outfit: 'couriersOutfit' },
    'barrier (Lineworker’s)': { outfit: 'lineworkersOutfit' },
    '+ 2 Humming': {
        outfit: 'lineworkersOutfit',
        affixes: { torso: ['humming'], legs: ['humming'] },
    },
};

interface Attack {
    amount: number;
    types: DamageMix;
    /** In seconds. */
    at: readonly number[];
}

const every = (count: number, seconds: number) =>
    Array.from({ length: count }, (_, index) => index * seconds);

const ATTACKS: Readonly<Record<string, Attack>> = {
    'smash of 40': { amount: 40, types: { kinetic: 1 }, at: [0] },
    'can of 18': { amount: 18, types: { kinetic: 1 }, at: [0] },
    '10 bites of 4 in 5 s': { amount: 4, types: { physical: 1 }, at: every(10, 0.5) },
    '3 smashes in 6 s': { amount: 40, types: { kinetic: 1 }, at: every(3, 3) },
};

function dress(world: World, { outfit, affixes: wanted = {} }: Wearing, types: DamageMix) {
    const actor = spawnActor(world, content, WEARER, { x: 0, y: 0 });
    const worn: Record<string, Item> = {};
    const { slots = [] } = getActorDef(content, actor).body ?? {};
    for (const kind of outfit ? outfits[outfit].kinds : []) {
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
                const id = isResisting ? (types.kinetic ? 'cushioned' : 'padded') : asked;
                const affix = getAffixDef(content, id);
                if (!(wornOn in affix.rollsOn))
                    throw new Error(`${affix.name} doesn’t roll on ${kind}`);
                const { min, max } = getRollRange(affix, LEVEL) ?? { min: 0, max: 0 };
                return { id, value: Math.round((min + max) / 2) };
            }),
        };
    }
    actor.inventory = { bag: [], worn };
    actor.health = getMaxHealth(content, actor);
    return actor;
}

/** The health that an attack takes, which may be more than there is. */
function suffer(wearing: Wearing, { amount, types, at }: Attack): number {
    const world = createWorld(1);
    const actor = dress(world, wearing, types);
    const hits = new Set(at.map((seconds) => Math.round(seconds * TICK_RATE)));
    let lost = 0;
    for (let tick = 0; tick <= Math.max(...hits); tick++, world.tick++) {
        recover(content, world, actor);
        if (!hits.has(tick)) continue;
        const hit = defend(content, world, actor, amount * getPowerFactor(LEVEL), types);
        lost += hit.dealt - hit.shielded;
    }
    return lost;
}

const width = Math.max(...Object.keys(CASES).map((name) => name.length));
console.log(`The health that attacks take at level ${LEVEL}, where amounts have grown with it.`);
console.log(
    `Smashes and cans are kinetic, bites physical, and Padded stands for the one that fits.\n`,
);
console.log(`${''.padEnd(width)}  health  ${Object.keys(ATTACKS).join('  ')}`);
for (const [name, wearing] of Object.entries(CASES)) {
    const health = getMaxHealth(content, dress(createWorld(1), wearing, {}));
    const cells = Object.entries(ATTACKS).map(([title, attack]) =>
        suffer(wearing, attack).toFixed(0).padStart(title.length),
    );
    console.log(`${name.padEnd(width)}  ${health.toFixed(0).padStart(6)}  ${cells.join('  ')}`);
}
