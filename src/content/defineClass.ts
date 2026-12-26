import type { ClassDef } from '../sim/api.ts';
import type { bodies } from './allBodies.ts';
import type { skills } from './allSkills.ts';

type Skill = keyof typeof skills;
type Body = keyof typeof bodies;

type GameClassDef<Memory extends object> = Omit<ClassDef<Memory>, 'team'> &
    Required<Pick<ClassDef<Memory>, 'name' | 'description' | 'look'>> & {
        bodies: readonly [usual: Body, ...others: Body[]];
        skills: readonly Skill[];
        opensAt?: Readonly<Partial<Record<Skill, number>>>;
        secondary?: Skill;
        otherDodges?: readonly Skill[];
        recall?: Skill;
    };

/** Defines a class that players can choose. Its hooks know the names in `memory`. */
export const defineClass = <Memory extends object>(def: GameClassDef<Memory>) => ({
    ...def,
    team: 'players' as const,
});
