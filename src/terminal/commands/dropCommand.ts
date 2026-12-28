import type { Rarity } from '../../sim/affixes.ts';
import { alterDef, getAlteredDef, listAffixesFor, openFor } from '../../sim/affixes.ts';
import { canEverWear } from '../../sim/content.ts';
import { getItemTags } from '../../sim/itemTags.ts';
import type { ItemDef } from '../../sim/items.ts';
import { getLevel } from '../../sim/levels.ts';
import {
    getItemLevel,
    HIGHEST_ITEM_LEVEL,
    listDropLevels,
    rollWanted,
} from '../../sim/monsterDrops.ts';
import { droppable, isSet, listWornOn, number, rarity as rarityType } from '../argumentTypes.ts';
import { CommandError } from '../commandError.ts';
import { defineWorldCommand, optional } from '../defineCommand.ts';
import { describeMade } from '../describeMade.ts';

const MOST_ITEMS = 50;
/** How often it rolls for one item that an affix has to make what was asked for. */
const MOST_TRIES = 5000;

/** Each rarity as a flag of its own, which is quicker to type. */
const RARITY_FLAGS = {
    ...{ common: isSet, magic: isSet, rare: isSet, legendary: isSet },
} satisfies Record<Rarity, typeof isSet>;

const describeLevels = (levels: readonly number[], wanted: number): string => {
    const next = levels.find((level) => level > wanted);
    if (next !== undefined) return `It does from level ${next} on`;
    const last = levels.at(-1);
    return last === undefined ? 'It never does' : `It only does up to level ${last}`;
};

export const dropCommand = defineWorldCommand({
    name: 'drop',
    help: 'Drops something random at your feet, as monsters do',
    details: [
        'It can be a slot, a tag such as a kind of weapon, or an item. Without one, it is anything.',
        'Rarities are as likely as from ordinary monsters, unless you ask for one, such as --rare',
        'The level is your own. Uniques only drop if you name them.',
    ],
    examples: ['drop', 'drop sword --legendary', 'drop hands --rarity rare --level 5 --count 3'],
    args: { what: optional(droppable) },
    flags: {
        rarity: rarityType,
        ...RARITY_FLAGS,
        level: number({ label: 'level', least: 1, most: HIGHEST_ITEM_LEVEL, isWhole: true }),
        count: number({ label: 'items', least: 1, most: MOST_ITEMS, isWhole: true }),
    },
    run({ content, world, player, simulation }, { what, level: given, count = 1, ...flags }) {
        const { loot } = content;
        if (!loot) throw new CommandError('Nothing drops here');
        const named = (Object.keys(RARITY_FLAGS) as Rarity[]).filter((one) => flags[one]);
        const rarities = [...new Set([...(flags.rarity ? [flags.rarity] : []), ...named])];
        if (rarities.length > 1)
            throw new CommandError(`It has only one rarity, not ${rarities.join(' and ')}`);
        const [rarity] = rarities;
        const level = given ?? getItemLevel({ level: getLevel(content, player) });
        const isIt = (kind: string, def: ItemDef) =>
            what === undefined || [kind, ...listWornOn(def), ...getItemTags(def)].includes(what);
        // Some tags mostly come from an affix, such as supporting.
        const isWanted = (kind: string, def: ItemDef) =>
            isIt(kind, def) ||
            listAffixesFor(content, def).some(([, affix]) => isIt(kind, alterDef(def, affix)));
        const canWear = (def: ItemDef) => canEverWear(content, player, def);
        const roll = () => {
            for (let tries = 0; tries < MOST_TRIES; tries++) {
                const one = rollWanted(openFor(content, player.kind), loot, level, world.rng, {
                    ...{ isWanted, canWear, rarity },
                });
                if (!one) {
                    const levels = listDropLevels(content, isWanted);
                    const problem = `${what ?? 'Anything'} doesn't drop at level ${level}`;
                    throw new CommandError(`${problem}. ${describeLevels(levels, level)}`);
                }
                if (isIt(one.kind, getAlteredDef(content, one))) return one;
            }
            throw new CommandError(
                `No ${rarity === undefined ? '' : `${rarity} `}item came out as ${what} in ${MOST_TRIES} tries. That takes an affix`,
            );
        };
        const made = Array.from({ length: count }, roll);
        const dropped = simulation.interventions.dropItems(player, made);
        return dropped.map((one) => `At your feet: ${describeMade(content, one, level)}`);
    },
});
