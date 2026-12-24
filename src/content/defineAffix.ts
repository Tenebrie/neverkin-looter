import type { AffixDef, AffixState } from '../sim/api.ts';
import { defineAffix as defineAnyAffix } from '../sim/api.ts';
import type { Wearable } from './defineItem.ts';
import type { ItemTag } from './itemTags.ts';

/** What affixes of the game are made of: only what our bodies wear, and tags that the game knows. */
type GameAffixDef<State extends AffixState = AffixState> = AffixDef<State, Wearable, ItemTag>;

/** What the affixes of a family have in common. */
export type AffixFamily = Partial<GameAffixDef>;

/** Defines an affix, with a type of its own for what it remembers. */
export const defineAffix = <State extends AffixState = AffixState>(def: GameAffixDef<State>) =>
    defineAnyAffix(def);
