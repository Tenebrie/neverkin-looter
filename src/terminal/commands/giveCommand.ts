import {
    alterDef,
    altersNothing,
    canHave,
    describeRollsOn,
    getRarity,
    getRollRange,
    openFor,
    RARITIES,
    rollItem,
} from '../../sim/affixes.ts';
import { getItemDef } from '../../sim/items.ts';
import { getItemTags } from '../../sim/itemTags.ts';
import { HIGHEST_ITEM_LEVEL, getItemLevel } from '../../sim/monsterDrops.ts';
import { affix, item, number, rarity as rarityType } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand, many, optional } from '../defineCommand.ts';
import { describeMade } from '../describeMade.ts';

/** More than any stack has. */
const MOST_ITEMS = 999;

export const giveCommand = defineWorldCommand({
    name: 'give',
    help: 'Makes an item for you, in your bag if there is room, or else at your feet',
    details: [
        'It rolls like one that dropped. With affixes but no rarity, it has only those, and what it always has.',
        'The level is that of the open rift, or 1.',
    ],
    examples: [
        'give windingKey --count 10',
        'give pointedHat rare',
        'give harbourCutlass --affix searing --level 5',
    ],
    args: { kind: item, rarity: optional(rarityType) },
    flags: {
        level: number({ label: 'level', least: 1, most: HIGHEST_ITEM_LEVEL, isWhole: true }),
        affix: many(affix),
        count: number({ label: 'items', least: 1, most: MOST_ITEMS, isWhole: true }),
    },
    run(
        { content, world, player, simulation },
        { kind, rarity: wanted, level: given, affix: affixes, count = 1 },
    ) {
        const def = getItemDef(content, kind);
        const { stack = 0 } = def.memento ?? {};
        if (count > 1 && count > stack)
            throw new CommandError(
                stack > 0 ? `Up to ${stack} of them stack` : `${kind} doesn't stack`,
            );
        const level = given ?? (world.rift ? getItemLevel(world.rift) : 1);
        const slots = [def.wornOn].flat();
        const families = new Set<string>();
        // As the item is with those that alter it, which roll first.
        const altered = affixes.reduce((one, id) => {
            const its = content.affixes?.[id];
            return its && canHave(one, id, its) ? alterDef(one, its) : one;
        }, def);
        for (const id of affixes) {
            const its = content.affixes?.[id];
            if (!its) continue;
            if (its.onlyFor !== undefined && its.onlyFor !== player.kind)
                throw new CommandError(`${id} is only for the class ${its.onlyFor}`);
            if (its.shelved) throw new CommandError(`${id} is shelved, so nothing rolls it`);
            if (!canHave(altered, id, its)) {
                const tags = getItemTags(altered);
                const has = tags.length > 0 ? ` and has the tags ${tags.join(', ')}` : '';
                throw new CommandError(
                    `${id} doesn't go on ${kind}, which is worn on ${slots.join(' or ')}${has}. It goes on ${describeRollsOn(its.rollsOn) || 'only what always has it'}`,
                );
            }
            if (altersNothing(its, def))
                throw new CommandError(`${id} changes nothing about ${kind}, so it never has it`);
            if (!getRollRange(its, level))
                throw new CommandError(
                    `${id} only rolls from level ${Math.min(...its.tiers.map((tier) => tier.level))} on`,
                );
            if (families.has(its.family))
                throw new CommandError(`An item has only one affix of the family ${its.family}`);
            families.add(its.family);
        }
        const rarity = wanted ?? getRarity({ affixes: affixes.map((id) => ({ id, value: 0 })) });
        const countOf = (side: string) =>
            affixes.filter((id) => content.affixes?.[id]?.kind === side).length;
        const { most, ofEach } = RARITIES[rarity];
        if (affixes.length > most || countOf('prefix') > ofEach || countOf('suffix') > ofEach)
            throw new CommandError(
                `A ${rarity} item has up to ${most} affixes, and up to ${ofEach} of each kind`,
            );
        const rolled = rollItem(openFor(content, player.kind), kind, level, rarity, world.rng, {
            wanted: affixes,
        });
        const keeps = [...affixes, ...(def.inherent ?? [])];
        const made =
            wanted === undefined
                ? {
                      ...rolled,
                      affixes: (rolled.affixes ?? []).filter(({ id }) => keeps.includes(id)),
                  }
                : rolled;
        const { item: added, isInBag } = simulation.interventions.giveItem(player, {
            ...made,
            ...(count > 1 && { count }),
        });
        const where = isInBag ? 'In your bag' : 'At your feet';
        return `${where}: ${describeMade(content, added, level)}`;
    },
});
