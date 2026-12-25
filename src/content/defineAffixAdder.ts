import type { ItemDef, Rarity } from '../sim/api.ts';
import { getRarity, listAdditions } from '../sim/api.ts';
import { defineMemento } from './defineMemento.ts';

/** Defines a memento that gives items of one rarity another affix, which may make them the next rarity. */
export const defineAffixAdder = ({
    on,
    drop,
    ...def
}: Pick<ItemDef, 'name' | 'icon' | 'effect' | 'flavor' | 'image'> & { on: Rarity; drop: number }) =>
    defineMemento(def, {
        picks: 'item',
        ...{ drop, sound: 'gain' },
        plan: (content, item) => (getRarity(item) === on ? listAdditions(content, item) : []),
    });
