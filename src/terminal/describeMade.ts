import { getItemName, getRarity } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { Item } from '../sim/items.ts';
import { getItemDef } from '../sim/items.ts';
import { getCount } from '../sim/stacks.ts';

/** What was made and what it rolled, by the names that commands take. */
export function describeMade(content: Content, made: Item, level: number): string {
    const { kind, affixes = [] } = made;
    const rolls = affixes.map(({ id, value }) => `${id} ${value}`).join(', ');
    const { name } = getItemName(content, made);
    if (getItemDef(content, kind).memento) return `${name} × ${getCount(made)}`;
    return `${name}, ${getRarity(made)} ${kind} of level ${level}${rolls && `: ${rolls}`}`;
}
