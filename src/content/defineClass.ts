import type { ClassDef, ItemRecipe } from '../sim/api.ts';
import type { bodies } from './allBodies.ts';
import type { items } from './allItems.ts';
import type { skills } from './allSkills.ts';

type Skill = keyof typeof skills;
type Body = keyof typeof bodies;

/** What an item is going to be. `firstLoot.test.ts` checks that it can have its affixes. */
export type GameRecipe = ItemRecipe & { kind: keyof typeof items };

type GameClassDef<Memory extends object> = Omit<ClassDef<Memory>, 'team'> &
    Required<Pick<ClassDef<Memory>, 'name' | 'description' | 'look'>> & {
        bodies: readonly [usual: Body, ...others: Body[]];
        skills: readonly Skill[];
        /** Something for every slot of all its bodies, and one weapon to try next to its own. */
        firstLoot: readonly GameRecipe[];
        opensAt?: Readonly<Partial<Record<Skill, number>>>;
        secondary?: Skill;
        otherDodges?: readonly Skill[];
        recall?: Skill;
    };

/** Defines a class that players can choose. Its reactions know the names in `memory`. */
export const defineClass = <Memory extends object>(def: GameClassDef<Memory>) => ({
    ...def,
    team: 'players' as const,
});
