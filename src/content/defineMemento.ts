import type { ItemDef, MementoDef } from '../sim/api.ts';

// Mementos: small things that people once owned, as the Bloom remembers them. It never understood what they
// were for, so it gave them a purpose of its own.

type Drawn = Pick<ItemDef, 'name' | 'icon' | 'effect' | 'flavor' | 'image'>;
/** Of each kind of memento, as `Omit` on the union would mix them up. */
type Used<T = MementoDef> = T extends MementoDef ? Omit<T, 'stack' | 'worth'> : never;

/** Defines a memento. All of them fill one cell, stack and sell alike. */
export const defineMemento = (def: Drawn, memento: Used): ItemDef & { wornOn: readonly [] } => ({
    ...def,
    wornOn: [],
    shape: ['#'],
    memento: { ...memento, stack: 20, worth: 3 },
});
