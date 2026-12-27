import type { Content } from '../../sim/content.ts';
import { getActorDef } from '../../sim/content.ts';
import type { Inventory } from '../../sim/inventory.ts';
import { getItemDef } from '../../sim/items.ts';
import type { Actor } from '../../sim/world.ts';
import type { Gain, MeasuredArms } from '../measurements.ts';
import type { GearedLife, Measure } from './gearedLife.ts';
import { averageGains, compareGains, compareLives, TRIED_LEVEL } from './gearedLife.ts';
import { addBase, canFightIn, listBases, takeOffPlace } from './measureItems.ts';

// What weapons are worth: the same player in the same fight with every way to arm themselves, which is one weapon
// or any two. None has affixes, so that only the bases differ.

type Worn = Inventory['worn'];

const nameArms = (weapons: readonly string[]): string => weapons.toSorted().join('+');

/** The weapons that someone holds, in the order of their names. */
export const getArms = (content: Content, worn: Worn): string[] =>
    [...new Map(Object.values(worn).map(({ id, kind }) => [id, kind])).values()]
        .filter((kind) => getItemDef(content, kind).weapon)
        .sort();

/** Each weapon that drops at a level alone, and every two of those that take one hand. */
export function listArms(content: Content, level: number): string[][] {
    const weapons = listBases(content, level)
        .filter((kind) => getItemDef(content, kind).weapon)
        .sort();
    const light = weapons.filter((kind) => (getItemDef(content, kind).fills ?? 1) === 1);
    return [
        ...weapons.map((kind) => [kind]),
        ...light.flatMap((kind, index) => light.slice(index).map((other) => [kind, other])),
    ];
}

/** What someone wears with these weapons instead of theirs. Undefined if they can't hold them or fight with them. */
export function takeArms(
    content: Content,
    actor: Actor,
    worn: Worn,
    weapons: readonly string[],
): Worn | undefined {
    const slots = getActorDef(content, actor).body?.slots ?? [];
    let changed = takeOffPlace(content, worn, 'weapon');
    for (const kind of weapons) {
        const added: Worn | undefined = slots
            .map(({ name }) => addBase(content, actor, changed, { kind, slot: name }))
            .find((one) => one !== undefined);
        if (!added) return undefined;
        changed = added;
    }
    return canFightIn(content, actor, changed) ? changed : undefined;
}

const findMedian = (values: readonly number[]): number =>
    values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

/** What every way to arm themselves is worth to someone, next to the one in the middle. */
export async function tryArms(
    content: Content,
    actor: Actor,
    worn: Worn,
    measure: Measure,
): Promise<Record<string, Gain>> {
    const tried: { name: string; result: Gain }[] = [];
    for (const weapons of listArms(content, TRIED_LEVEL)) {
        const having = takeArms(content, actor, worn, weapons);
        if (having) tried.push({ name: nameArms(weapons), result: await measure(having) });
    }
    const usual = (part: keyof Gain) => findMedian(tried.map(({ result }) => result[part]));
    const middle = { 1: usual(1), 5: usual(5), survival: usual('survival') };
    return Object.fromEntries(
        tried.map(({ name, result }) => [name, compareGains(result, middle)] as const),
    );
}

/** What many lives say about every way to arm oneself, by class and by what they want. */
export function summariseArms(lives: readonly GearedLife[]): MeasuredArms[] {
    const groups = Map.groupBy(lives, ({ kind, build }) => `${kind} ${build}`);
    return [...groups.values()].flatMap((alike) => {
        const compared = compareLives(alike);
        const holds = ({ arms }: GearedLife, name: string) => nameArms(arms) === name;
        const names = new Set([
            ...alike.flatMap(({ gains }) => Object.keys(gains.arms)),
            ...alike.map(({ arms }) => nameArms(arms)),
        ]);
        return [...names].flatMap((name): MeasuredArms[] => {
            const [first] = alike;
            if (!first) return [];
            const gains = alike.flatMap((life) => life.gains.arms[name] ?? []);
            const { share, having } = compared((life) => holds(life, name));
            return [
                {
                    ...{ kind: first.kind, build: first.build, weapons: name.split('+') },
                    ...(gains.length > 0 && { gain: averageGains(gains) }),
                    ...{ heldBy: share, ...having },
                },
            ];
        });
    });
}
