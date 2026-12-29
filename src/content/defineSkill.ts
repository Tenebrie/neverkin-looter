import type { SkillDef, SkillValues, StrikeMaterial, TrackingDef } from '../sim/api.ts';
import type { ItemTag } from './itemTags.ts';

/** What the skill bar needs, on top of the rules. */
type PlayerSkillDef<Values extends SkillValues> = SkillDef<Values> &
    Required<Pick<SkillDef<Values>, 'name' | 'description' | 'icon' | 'theme' | 'vfx'>> & {
        needs?: ItemTag | StrikeMaterial;
    };

/**
 * Defines a skill. `execute` and `description` know the names in `values`. It follows the mouse until
 * it takes effect, as anything else feels like it ignores the player.
 */
export const definePlayerSkill = <Values extends SkillValues>(
    def: PlayerSkillDef<Values>,
): PlayerSkillDef<Values> => ({ followsAim: true, ...def });

/** The dodge of a body, which has the colours of whichever class uses it. */
export const defineBodyDodge = <Values extends SkillValues>(
    def: Omit<PlayerSkillDef<Values>, 'theme'>,
): SkillDef<Values> => ({ followsAim: true, ...def });

/** The same for skills that nobody sees in a skill bar. An attack of a monster is one of the two below instead. */
export const defineMonsterSkill = <Values extends SkillValues>(def: SkillDef<Values>) => def;

/** The longest that a basic attack of a monster winds up, in seconds: one sees it coming, but can't walk away. */
export const LONGEST_BASIC_WINDUP = 0.25;

/**
 * How fast monsters go on turning towards their target while an attack winds up, in degrees per second (the user). A shot from
 * afar only needs a little. Up close, someone passes that in a blink, so what lands right in front turns faster. A heavy
 * blow hardly turns: whoever begins one goes through with it.
 */
export const TURNING = { shot: 20, strike: 60, heavyStrike: 17 } as const;
/** The last part of its wind-up in which a heavy blow holds still. */
const HEAVY_HOLDS = 1 / 3;

/**
 * How an attack finds its target: a `shot`, or whatever else goes far, a `strike` right in front and a `heavyStrike` turn along as
 * `TURNING` says, or as many degrees per second as one says instead. What comes down on a `spot` that was aimed at stays there. With
 * `again`, it lets go several times, see `TrackingDef`.
 */
type Aims = Turning | 'spot' | { by: Turning; again: readonly number[] };
type Turning = keyof typeof TURNING | { degrees: number };

/** What is all around its user needs no aim. Everything else says how it does. */
type Aimed = { hitsAllAround: true; aims?: undefined } | { hitsAllAround?: undefined; aims: Aims };

/** See `Aims`. */
export function toTracking(aims: Exclude<Aims, 'spot'>, windup = 0): TrackingDef {
    const { by, again } =
        typeof aims === 'object' && 'by' in aims ? aims : { by: aims, again: undefined };
    const degrees = typeof by === 'string' ? TURNING[by] : by.degrees;
    return {
        speed: toRadians(degrees),
        ...(by === 'heavyStrike' && { holds: windup * HEAVY_HOLDS }),
        ...(again && { again }),
    };
}

/** The same skill, with what its `aims` come to. */
function aim<Def extends Pick<SkillDef, 'windup'>>({
    aims,
    ...def
}: Def & Aimed): Omit<Def, 'aims'> & Pick<SkillDef, 'tracks'> {
    return {
        ...def,
        ...(aims !== undefined && aims !== 'spot' && { tracks: toTracking(aims, def.windup) }),
    };
}

/**
 * What a monster does that players see coming, so that they can get out of it. It hurts a lot: `getWarnedDamage` says how
 * much, by how long it warns. Whatever a boss or an elite modifier does to players is one of these.
 */
export const defineWarnedAttack = <Values extends SkillValues>(
    def: AttackDef<Values, 'isWarned'>,
): SkillDef<Values> => ({ ...aim(def), isWarned: true });

type AttackDef<Values extends SkillValues, Without extends keyof SkillDef> = Omit<
    SkillDef<Values>,
    Without | 'tracks' | 'hitsAllAround'
> &
    Aimed;
type BasicAttackDef<Values extends SkillValues> = AttackDef<Values, 'vfx'> & {
    vfx: Omit<NonNullable<SkillDef<Values>['vfx']>, 'windup' | 'isSudden'>;
};

/**
 * What a monster does all the time. Nothing warns of it, so some of it always hits, and none of it hurts much.
 * Whatever hurts a lot, and all that bosses and elite modifiers do, is a `defineWarnedAttack`.
 */
export const defineBasicAttack = <Values extends SkillValues>(
    def: BasicAttackDef<Values>,
): SkillDef<Values> => {
    if (def.windup > LONGEST_BASIC_WINDUP)
        throw new Error(`A basic attack winds up for ${LONGEST_BASIC_WINDUP} s at most`);
    return { ...aim(def), vfx: { ...def.vfx, isSudden: true } };
};

/** How fast one walks while using most skills, as a share of the usual. Those that root one more say so themselves. */
export const CAST_PACE = 0.5;

export const toRadians = (value: number) => (value * Math.PI) / 180;
