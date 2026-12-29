import type { AffixPower, WornEffectDef, WornState } from './affixes.ts';
import { findAffixDef, isActive, raiseValue } from './affixes.ts';
import type { ActorDef, Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { Inventory } from './inventory.ts';
import { getWornItems } from './inventory.ts';
import type { Item, RolledAffix } from './items.ts';
import { getImplicit, getItemDef } from './items.ts';
import type { Actor, ActorIdentity } from './world.ts';

// What the affixes of worn items come to, which is what they rolled and the Affix Power that others give
// them. Whatever goes by an affix's value asks here, so that everything agrees on it.

/** What decides which weapons someone holds. */
export type Wielder = ActorIdentity & Partial<Pick<Actor, 'inventory' | 'chosenSkills'>>;

const EMPTY_HANDED: WornState = { isSingleWielding: false, isUnarmed: true };
/** What was found for something worn, which never changes: whoever changes gear gets another object. */
const wornStates = new WeakMap<object, { content: Content; body: unknown; state: WornState }>();

export function getWornState(content: Content, actor: Wielder): WornState {
    const { inventory } = actor;
    if (!inventory) return EMPTY_HANDED;
    const { body } = getActorDef(content, actor);
    const known = wornStates.get(inventory.worn);
    if (known?.content === content && known.body === body) return known.state;
    const state = {
        isSingleWielding: isSingleWielding(content, body, inventory),
        isUnarmed: !getWornItems(inventory).some(({ kind }) => getItemDef(content, kind).weapon),
    };
    wornStates.set(inventory.worn, { content, body, state });
    return state;
}

/** Whether they hold one weapon in one hand, and nothing in the other. */
function isSingleWielding(content: Content, body: ActorDef['body'], inventory: Inventory): boolean {
    const [held, ...others] = getWornItems(inventory)
        .map(({ kind }) => getItemDef(content, kind))
        .filter(({ weapon }) => weapon);
    if (!held || others.length > 0) return false;
    const { slots = [] } = body ?? {};
    const hands = slots.filter(({ takes }) => [held.wornOn].flat().includes(takes));
    // What fills both hands is in both, and what isn't a weapon, such as a shield, is in the other.
    return hands.filter(({ name }) => inventory.worn[name]).length === 1;
}

/**
 * How many pieces of its outfit someone has on with this one, whichever of its bases they are. It counts itself, also
 * while it isn't worn, and nothing else for an item of no outfit.
 */
export function countPieces(content: Content, { inventory }: Wielder, item: Item): number {
    const { outfit } = getItemDef(content, item.kind);
    if (outfit === undefined || !inventory) return 1;
    const others = getWornItems(inventory).filter(
        ({ id, kind }) => id !== item.id && getItemDef(content, kind).outfit === outfit,
    );
    return 1 + others.length;
}

/** Whether someone has as much of its outfit on as something worn needs. Only implicits need any of it. */
const hasPieces = (content: Content, actor: Wielder, item: Item, def: WornEffectDef): boolean =>
    !('pieces' in def) || countPieces(content, actor, item) >= def.pieces;

/** Whether an affix or the implicit of an item does anything for its wearer, with what they have on. */
export const isWorking = (
    content: Content,
    actor: Wielder,
    item: Item,
    def: WornEffectDef,
): boolean =>
    isActive(def, actor.kind, getWornState(content, actor)) && hasPieces(content, actor, item, def);

/** An affix of something worn, or its implicit. */
export interface WornAffix {
    item: Item;
    id: string;
    def: WornEffectDef;
    /** What it comes to now. */
    value: number;
    /** The Affix Power it gets: 0.5 for half as much again as it rolled. */
    power: number;
}

/** Works out every affix and implicit that does anything now, see `AffixEffects.needs`. */
function workOut(content: Content, actor: Wielder & { inventory: Inventory }): WornAffix[] {
    const { worn } = actor.inventory;
    const items = getWornItems(actor.inventory);
    const active = items.flatMap((item) =>
        (item.affixes ?? []).flatMap(({ id, value }) => {
            const def = findAffixDef(content, id);
            return def && isWorking(content, actor, item, def) ? [{ item, id, def, value }] : [];
        }),
    );
    const implicits = items.flatMap((item): WornAffix[] => {
        const { id, value } = getImplicit(content, item) ?? {};
        const def = id === undefined ? undefined : content.implicits?.[id];
        if (id === undefined || value === undefined || !def) return [];
        // What makes more of an implicit, such as a talent that has it count twice, would raise its value here, which its stats, its
        // reactions and its tooltip all go by.
        return isWorking(content, actor, item, def) ? [{ item, id, def, value, power: 0 }] : [];
    });
    const { slots = [] } = getActorDef(content, actor).body ?? {};
    const reaches = ({ to }: AffixPower, from: Item, item: Item) =>
        to === 'thisItem'
            ? from === item
            : slots.some(({ name, takes }) => worn[name]?.id === item.id && to.includes(takes));
    const givers = active.flatMap(({ item, def, value }) =>
        (def.power ?? []).map((power) => ({ from: item, power, share: power.share(value) })),
    );
    const affixes = active.map(({ item, id, def, value: rolled }) => {
        const power = def.power
            ? 0
            : givers
                  .filter((giver) => reaches(giver.power, giver.from, item))
                  .reduce((sum, { share }) => sum + share, 0);
        return { item, id, def, value: raiseValue(rolled, power), power };
    });
    return [...implicits, ...affixes];
}

type ByDef = Map<ActorDef, readonly WornAffix[]>;
/** What someone wears is replaced, never changed, so the same always comes to the same on a body. */
const cache = new WeakMap<Content, WeakMap<Inventory['worn'], ByDef>>();
const NONE: readonly WornAffix[] = [];

/** Every affix and implicit of what it wears that does anything now. The same list for as long as it wears the same. */
export function listWornAffixes(content: Content, actor: Wielder): readonly WornAffix[] {
    const { inventory } = actor;
    if (!inventory) return NONE;
    const byWorn = cache.get(content) ?? new WeakMap<Inventory['worn'], ByDef>();
    cache.set(content, byWorn);
    const byDef = byWorn.get(inventory.worn) ?? new Map<ActorDef, readonly WornAffix[]>();
    byWorn.set(inventory.worn, byDef);
    const def = getActorDef(content, actor);
    const known = byDef.get(def) ?? workOut(content, { ...actor, inventory });
    byDef.set(def, known);
    return known;
}

/** What an affix or the implicit of an item comes to in someone's hands now: only its own value, if it does nothing there. */
export function getAffixValue(
    content: Content,
    actor: Wielder,
    item: Item,
    { id, value }: RolledAffix,
): Pick<WornAffix, 'value' | 'power'> {
    const worn = listWornAffixes(content, actor).find(
        (one) => one.item.id === item.id && one.id === id,
    );
    return worn ?? { value, power: 0 };
}
