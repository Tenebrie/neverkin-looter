import type { ActorDef } from '../sim/api.ts';
import type { skills } from './allSkills.ts';

type Skill = keyof typeof skills;

type GameActorDef<Memory extends object> = ActorDef<Memory> &
    Required<Pick<ActorDef<Memory>, 'model'>> & {
        skills: readonly Skill[];
        secondary?: Skill;
        dodge?: Skill;
        recall?: Skill;
    };

/** Defines a player, monster or anyone else. Its hooks know the names in `memory`. */
export const defineActor = <Memory extends object>(def: GameActorDef<Memory>) => def;
