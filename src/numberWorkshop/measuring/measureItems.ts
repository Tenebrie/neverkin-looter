import type { Content } from '../../sim/content.ts';
import { getActorDef } from '../../sim/content.ts';
import type { Inventory } from '../../sim/inventory.ts';
import { getSlotsFor } from '../../sim/inventory.ts';
import type { ItemDef } from '../../sim/items.ts';
import { getItemDef } from '../../sim/items.ts';
import type { Actor } from '../../sim/world.ts';
import type { Gain, MeasuredItem, MeasuredPlace } from '../measurements.ts';
import { canFight } from './gearedPlayer.ts';
import type { GearedLife, Measure } from './gearedLife.ts';
import {
    averageByBuild,
    averageGains,
    compareGains,
    compareLives,
    TRIED_LEVEL,
} from './gearedLife.ts';

// What each base is worth: the same player in the same fight with it, next to all others that they could wear
// there. None has affixes, so that only the bases differ.

type Worn = Inventory['worn'];

/** Above those of everything that they found. */
const FIRST_ID = 900_000;

/** Where something is worn, in one word. What goes on feet and hooves is the same to those who have either. */
export function getItemPlace({ wornOn }: Pick<ItemDef, 'wornOn'>): string {
    const [first = ''] = [wornOn].flat();
    return first === 'hooves' ? 'feet' : first;
}

/** Everything that drops at a level and is worn, except what turns its wearer into something else. */
const listBases = ({ items = {} }: Content, level: number): string[] =>
    Object.entries(items).flatMap(([kind, { drop = 0, dropLevels, memento, turnsInto }]) => {
        const { from = 1, to = Infinity } = dropLevels ?? {};
        const isWorn = drop > 0 && !memento && turnsInto === undefined;
        return isWorn && from <= level && level <= to ? [kind] : [];
    });

const takeOffPlace = (content: Content, worn: Worn, place: string): Worn =>
    Object.fromEntries(
        Object.entries(worn).filter(
            ([, { kind }]) => getItemPlace(getItemDef(content, kind)) !== place,
        ),
    );

/**
 * What someone wears with a base in every slot of its place that takes it, such as one in each hand, instead of
 * what they had there. Undefined if they can't wear it, or can't fight with it.
 */
export function wearBase(
    content: Content,
    actor: Actor,
    worn: Worn,
    kind: string,
    level: number = TRIED_LEVEL,
): Worn | undefined {
    const { body } = getActorDef(content, actor);
    const { inventory } = actor;
    if (!body || !inventory) return undefined;
    const def = getItemDef(content, kind);
    let changed = takeOffPlace(content, worn, getItemPlace(def));
    let count = 0;
    for (const { name } of body.slots) {
        if (name in changed || (count > 0 && def.tags?.includes('singleWielding'))) continue;
        // What has the id of something else that they wear would count as the same thing.
        const id = Math.max(FIRST_ID, ...Object.values(changed).map((one) => one.id + 1));
        const item = { id, kind, level };
        const slots = getSlotsFor(content, body, { ...inventory, worn: changed }, item, name);
        if (!slots || slots.some((slot) => slot.name in changed)) continue;
        changed = {
            ...changed,
            ...Object.fromEntries(slots.map((slot) => [slot.name, item] as const)),
        };
        count++;
    }
    if (count === 0) return undefined;
    actor.inventory = { ...inventory, worn: changed };
    const isArmed = canFight(content, actor);
    actor.inventory = inventory;
    return isArmed ? changed : undefined;
}

/** What each base is worth to someone, and what all that they wear in each place adds. */
export async function tryItems(
    content: Content,
    actor: Actor,
    worn: Worn,
    measure: Measure,
): Promise<{ items: Record<string, Gain>; places: Record<string, Gain> }> {
    const tried: { kind: string; place: string; result: Gain }[] = [];
    for (const kind of listBases(content, TRIED_LEVEL)) {
        const having = wearBase(content, actor, worn, kind);
        const place = getItemPlace(getItemDef(content, kind));
        if (having) tried.push({ kind, place, result: await measure(having) });
    }
    const items = Object.fromEntries(
        [...Map.groupBy(tried, ({ place }) => place).values()].flatMap((all) => {
            const usual = averageGains(all.map(({ result }) => result));
            return all.map(({ kind, result }) => [kind, compareGains(result, usual)] as const);
        }),
    );
    const asTheyAre = await measure(worn);
    const places: Record<string, Gain> = {};
    for (const place of new Set(
        Object.values(worn).map(({ kind }) => getItemPlace(getItemDef(content, kind))),
    ))
        // Nobody can fight as they should without a weapon.
        if (place !== 'weapon')
            places[place] = compareGains(
                asTheyAre,
                await measure(takeOffPlace(content, worn, place)),
            );
    return { items, places };
}

/** What many lives say about each base. Those that nobody could wear are left out. */
export function summariseItems(content: Content, lives: readonly GearedLife[]): MeasuredItem[] {
    return listBases(content, TRIED_LEVEL).flatMap((kind) => {
        const tried = lives.flatMap(({ kind: who, build, gains }) => {
            const gain = gains.items[kind];
            return gain ? [{ who, build, gain }] : [];
        });
        if (tried.length === 0) return [];
        const byClass = Map.groupBy(tried, ({ who }) => who);
        const able = lives.filter((life) => byClass.has(life.kind));
        const worth = compareLives(able)((life) => life.wears.items.includes(kind));
        return [
            {
                ...{ kind, place: getItemPlace(getItemDef(content, kind)) },
                gains: Object.fromEntries(
                    [...byClass].map(([who, all]) => [who, averageByBuild(all)] as const),
                ),
                ...{ wornBy: worth.share, ...worth.having },
            },
        ];
    });
}

export function summarisePlaces(lives: readonly GearedLife[]): MeasuredPlace[] {
    const places = [...new Set(lives.flatMap(({ gains }) => Object.keys(gains.places)))];
    return places.map((place) => ({
        place,
        gains: averageByBuild(
            lives.flatMap(({ build, gains }) => {
                const gain = gains.places[place];
                return gain ? [{ build, gain }] : [];
            }),
        ),
    }));
}
