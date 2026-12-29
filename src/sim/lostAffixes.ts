import { changeForBoth } from './heardBuffs.ts';
import { forgetTransientState } from './affixes.ts';
import { takeBuff } from './buffs.ts';
import type { Content } from './content.ts';
import { getBuffDef } from './content.ts';
import type { Inventory } from './inventory.ts';
import { getWornItems } from './inventory.ts';
import { getItemDef } from './items.ts';
import type { BuffName } from './names.ts';
import type { Actor } from './world.ts';
import { getWornState, listWornAffixes } from './wornAffixes.ts';

// What affixes leave behind once they do nothing any more, because their item came off or what they need
// is gone, see `AffixDef.needs`. The same goes for the effects of items, see `ItemDef.needs`.

/**
 * Takes away the buffs of affixes and items that no longer do anything, see `AffixDef.ownBuffs`. Of one whose
 * strongest stays, no more is left than the strongest of those that still do something would give.
 */
function takeLostBuffs(content: Content, actor: Actor): void {
    const worn = listWornAffixes(content, actor);
    const state = getWornState(content, actor);
    const byItems = (actor.inventory ? getWornItems(actor.inventory) : [])
        .map(({ kind }) => getItemDef(content, kind))
        .filter((def) => def.needs?.(state) ?? true)
        .flatMap(({ ownBuffs = [] }) => ownBuffs);
    const own = new Set(
        [content.affixes, content.implicits, content.items]
            .flatMap((defs) => Object.values<{ ownBuffs?: readonly BuffName[] }>(defs ?? {}))
            .flatMap(({ ownBuffs = [] }) => ownBuffs),
    );
    for (const buff of own) {
        const had = actor.buffs[buff];
        if (!had || byItems.includes(buff)) continue;
        const values = worn.flatMap(({ def, value }) =>
            def.ownBuffs?.includes(buff) ? [Math.round(value)] : [],
        );
        const isStrength = getBuffDef(content, buff).strongestStays === true;
        const most = values.length > 0 && !isStrength ? Infinity : Math.max(0, ...values);
        if (had.stacks > most)
            // Clients replay what is done with items.
            changeForBoth(actor, (one) => takeBuff(one, buff, had.stacks - most));
    }
}

/** Call when what someone wears has changed, with what they had before. */
export function settleLostAffixes(
    content: Content,
    actor: Actor,
    before: Inventory | undefined,
): void {
    if (before?.worn === actor.inventory?.worn) return;
    const worn = listWornAffixes(content, actor);
    for (const item of before ? getWornItems(before) : []) {
        const active = worn.filter((one) => one.item === item).map(({ id }) => id);
        forgetTransientState(content, item, active);
    }
    takeLostBuffs(content, actor);
}

/** Call when someone dies, who loses their buffs as well. */
export function forgetOnDeath(content: Content, { inventory }: Actor): void {
    for (const item of inventory ? getWornItems(inventory) : [])
        forgetTransientState(content, item);
}
