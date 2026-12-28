import type { ActorDef } from '../sim/api.ts';
import type { skills } from './allSkills.ts';

type Skill = keyof typeof skills;

type GameActorDef<Memory extends object> = ActorDef<Memory> &
    Required<Pick<ActorDef<Memory>, 'model'>> & {
        skills: readonly Skill[];
        opensAt?: Readonly<Partial<Record<Skill, number>>>;
        secondary?: Skill;
        dodge?: Skill;
        recall?: Skill;
    };

/**
 * How quickly monsters turn, in radians per second, unless they say otherwise. Fast, but stepping
 * behind one still buys a moment. Players turn at once.
 */
const MONSTER_TURN_SPEED = 6;

/** Defines a player, monster or anyone else. Its reactions know the names in `memory`. */
export const defineActor = <Memory extends object>(
    def: GameActorDef<Memory>,
): GameActorDef<Memory> =>
    def.team === 'monsters' ? { turnSpeed: MONSTER_TURN_SPEED, ...def } : def;
