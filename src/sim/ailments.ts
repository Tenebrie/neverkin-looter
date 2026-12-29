import type { BuffName } from './names.ts';
import { getDamageDealt, getMaxHealth, getRadius, getTitle } from './actorStats.ts';
import type { Attempt } from './attempt.ts';
import type { BuildUpOutcome } from './buffs.ts';
import { buildUpTo, fillBuildUp, getKeptBuildUp, giveBuff, takeBuff } from './buffs.ts';
import type { Combat, TypePart } from './combat.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { SimEvent } from './events.ts';
import type { DamageType, Power } from './stats.ts';
import { getIncrease, getPower, getPowerWorth, getStats } from './stats.ts';
import type { Actor, World } from './world.ts';

/**
 * What the effect of a damage type can see and do to whoever took a hit of it, see
 * `DamageTypeDef.onHit`. Runs only on the server.
 */
export interface AilmentContext {
    readonly target: Readonly<Actor>;
    readonly maxHealth: number;
    /** Players never lose control for long, so effects that would lock them down stop short. */
    readonly isPlayer: boolean;
    /** Important enough to have a title, such as a boss, so that it can't be locked down either. */
    readonly isTitled: boolean;
    /**
     * How strong the hit was for whoever dealt it, by the damage of this type that reached the body: 1 for
     * as much as their power, which is their attack damage or spell power, whichever is more. So a skill
     * fills buildups by what it deals, and better gear doesn't fill them faster. Those without any power
     * hit with a strength of 1 when all of the hit was this type and nothing took any away.
     */
    readonly strength: number;
    /**
     * How much of this type's status the hit builds up, for whoever dealt it: 1, and more by their
     * buildup of this type, see `StatName`, and by the hit's own, see `Attack.buildUp`. Each type's
     * effect multiplies what it builds up by it.
     */
    readonly buildUp: number;
    /**
     * How strong this type's status is that comes of it, for whoever dealt the hit: 1, and more by their stat,
     * see `StatusStat`. Harm multiplies by it, and what takes away control lasts by it.
     */
    readonly statusPower: number;
    /** What multiplies the parts of a strike, for whoever dealt the hit: 1, and more by their stats. */
    readonly strikePower: { readonly target: number; readonly nearby: number };
    /**
     * What one share of a power comes to for whoever dealt the hit, with what increases a hit of this
     * type, as for their skills. Nothing if they are gone.
     */
    power(power: Power): number;
    /** Brings whoever was hit this much closer to a buff that has to be built up, see `BuffDef.builtUpBy`. */
    buildUpTo(buff: BuffName, amount: number): void;
    /**
     * Fills a buildup that everyone's hits share, and returns what comes of it once it is full. `full` is what
     * would if hits like this one filled all of it, of which this adds its portion, see `fillBuildUp`.
     */
    fill<Outcome extends BuildUpOutcome>(
        buff: BuffName,
        amount: number,
        full: Outcome,
    ): Outcome | undefined;
    /** Gives one that takes this much health in all, on top of any others. */
    harm(buff: BuffName, amount: number): void;
    stacksOf(buff: BuffName): number;
    /** Given by whoever dealt the hit, so that what it does counts as theirs. It `lasts` so many times as long as usual. */
    give(buff: BuffName, stacks?: number, lasts?: number): void;
    /** Takes away everything, unless told how much. */
    take(buff: BuffName, stacks?: number): void;
    /**
     * Strikes the target with this type, for whoever dealt the hit, and its friends around it, who share a part
     * of it. Leaves no effects of its own, so it fills no buildup, and everyone sees the type's explosion.
     */
    strike(radius: number, amount: StrikeAmount): void;
}

/**
 * How hard a strike hits. It always deals all of its damage: `jumps` of it goes to the others that it reaches, split
 * evenly, and if there are none, the target takes everything. So it deals no more to a crowd than to one.
 */
export interface StrikeAmount {
    /** What all of it comes to on the target, for those who strike it. */
    target: number;
    /** What all of it comes to on the others, which is more or less by the stats of those who strike. */
    nearby: number;
    /** The share that goes to others, from 0 to 1. */
    jumps: number;
}

/** What someone's powers and their increases come to for a hit of a type, for one share of a power. */
const getTypedPower = (content: Content, hitter: Actor, type: DamageType, power: Power): number =>
    getPower(content, hitter, power) *
    getIncrease(content, hitter, getStats(content, hitter), { [type]: 1 }) *
    getDamageDealt(content, hitter);

/** What a hit of a type with a strength of 1 deals for someone, see `AilmentContext.strength`. */
export const getPlainHit = (content: Content, hitter: Actor, type: DamageType): number =>
    Math.max(
        getTypedPower(content, hitter, type, 'attack'),
        getTypedPower(content, hitter, type, 'spell') * getPowerWorth(content, 'spell'),
    );

/** Lets the damage types do what they do to those they hit. */
export function createAilments(
    content: Content,
    world: World,
    combat: () => Combat,
    emit: (event: SimEvent) => void,
    attempt: Attempt,
) {
    const strike = (
        target: Actor,
        source: number,
        type: DamageType,
        radius: number,
        { target: onTarget, nearby, jumps }: StrikeAmount,
    ) => {
        const position = { ...target.position };
        const { team } = getActorDef(content, target);
        const kind = world.actors.find(({ id }) => id === source)?.kind ?? target.kind;
        emit({ type: 'explosion', source, kind, damageType: type, position, radius });
        const struck = world.actors.filter((friend) => {
            if (friend !== target && jumps <= 0) return false;
            if (friend.health <= 0 || getActorDef(content, friend).team !== team) return false;
            const [x, y] = [friend.position.x - position.x, friend.position.y - position.y];
            if (Math.hypot(x, y) > radius + getRadius(content, friend)) return false;
            return friend === target || combat().sees(position, friend);
        });
        const others = struck.filter((friend) => friend !== target).length;
        const [kept, each] = others > 0 ? [1 - jumps, jumps / others] : [1, 0];
        for (const friend of struck) {
            // Everyone it reaches is struck too, and everyone can see that.
            if (friend !== target) {
                const at = { ...friend.position };
                const near = getRadius(content, friend) + 0.3;
                emit({
                    type: 'explosion',
                    source,
                    kind,
                    damageType: type,
                    position: at,
                    radius: near,
                });
            }
            const attack = {
                source,
                target: friend,
                amount: friend === target ? onTarget * kept : nearby * each,
                types: { [type]: 1 },
                quiet: true,
                cause: 'strike' as const,
            };
            combat().attack(attack, () => {});
        }
    };
    return {
        /**
         * What each type dealt to someone's health, after armor, resistances and barrier. `more` is
         * how much more the hit builds up on its own.
         */
        hit(
            target: Actor,
            source: number,
            parts: Partial<Record<DamageType, TypePart>>,
            more = 0,
        ): void {
            const def = getActorDef(content, target);
            const hitter = world.actors.find(({ id }) => id === source);
            for (const [type, { amount, share }] of Object.entries(parts) as [
                DamageType,
                TypePart,
            ][]) {
                const typeDef = content.damageTypes?.[type];
                if (!typeDef?.onHit || amount <= 0 || target.health <= 0) continue;
                const power = (kind: Power) =>
                    hitter ? getTypedPower(content, hitter, type, kind) : 0;
                const plain = hitter ? getPlainHit(content, hitter, type) : 0;
                const stats = hitter && getStats(content, hitter);
                const own = stats?.[`${type}BuildUp`] ?? 0;
                const statusPower = 1 + (type === 'life' ? 0 : (stats?.[`${type}Status`] ?? 0));
                const buildUp = Math.max(0, 1 + own + more);
                const kept = hitter ? getKeptBuildUp(content, hitter) : 0;
                const ctx: AilmentContext = {
                    target,
                    maxHealth: getMaxHealth(content, target),
                    isPlayer: def.team === 'players',
                    isTitled: getTitle(content, target) !== undefined,
                    strength: plain > 0 ? amount / plain : share,
                    buildUp,
                    statusPower,
                    strikePower: {
                        target: 1 + (stats?.strikeOnTarget ?? 0),
                        nearby: 1 + (stats?.strikeNearby ?? 0),
                    },
                    power,
                    buildUpTo: (buff, amount) =>
                        buildUpTo(content, target, buff, source, {
                            amount,
                            kept,
                            power: statusPower,
                        }),
                    fill: (buff, amount, full) =>
                        fillBuildUp(content, target, buff, source, { amount, full, kept }),
                    harm: (buff, amount) =>
                        giveBuff(content, target, buff, source, { harm: amount }),
                    stacksOf: (buff) => target.buffs[buff]?.stacks ?? 0,
                    give: (buff, stacks, lasts = 1) =>
                        giveBuff(content, target, buff, source, { stacks, kept, lasts }),
                    take: (buff, stacks) => takeBuff(target, buff, stacks),
                    strike: (radius, all) => strike(target, source, type, radius, all),
                };
                attempt(() => typeDef.onHit?.(ctx, amount));
            }
        },
    };
}
