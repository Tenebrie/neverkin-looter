import { getMaxHealth, getRadius, getTitle } from './actorStats.ts';
import { giveBuff, takeBuff } from './buffs.ts';
import type { Combat } from './combat.ts';
import type { Content } from './content.ts';
import { getActorDef } from './content.ts';
import type { SimEvent } from './events.ts';
import type { DamageType } from './stats.ts';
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
    stacksOf(buff: string): number;
    /** Given by whoever dealt the hit, so that what it does counts as theirs. */
    give(buff: string, stacks?: number): void;
    /** Takes away everything, unless told how much. */
    take(buff: string, stacks?: number): void;
    /**
     * Strikes the target and its friends around it with this type, for whoever dealt the hit. Leaves
     * no effects of its own, and everyone sees the type's explosion.
     */
    strike(radius: number, amount: number): void;
}

/** Lets the damage types do what they do to those they hit. */
export function createAilments(
    content: Content,
    world: World,
    combat: () => Combat,
    emit: (event: SimEvent) => void,
) {
    const strike = (
        target: Actor,
        source: number,
        type: DamageType,
        radius: number,
        amount: number,
    ) => {
        const position = { ...target.position };
        const { team } = getActorDef(content, target.kind);
        const kind = world.actors.find(({ id }) => id === source)?.kind ?? target.kind;
        emit({ type: 'explosion', source, kind, damageType: type, position, radius });
        const struck = world.actors.filter((friend) => {
            if (friend.health <= 0 || getActorDef(content, friend.kind).team !== team) return false;
            const [x, y] = [friend.position.x - position.x, friend.position.y - position.y];
            return Math.hypot(x, y) <= radius + getRadius(content, friend);
        });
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
                amount,
                types: { [type]: 1 },
                quiet: true,
                cause: 'strike' as const,
            };
            combat().attack(attack, () => {});
        }
    };
    return {
        /** What each type dealt to someone's health, after armor, resistances and barrier. */
        hit(target: Actor, source: number, parts: Partial<Record<DamageType, number>>): void {
            const def = getActorDef(content, target.kind);
            for (const [type, amount] of Object.entries(parts) as [DamageType, number][]) {
                const typeDef = content.damageTypes?.[type];
                if (!typeDef?.onHit || amount <= 0 || target.health <= 0) continue;
                typeDef.onHit(
                    {
                        target,
                        maxHealth: getMaxHealth(content, target),
                        isPlayer: def.team === 'players',
                        isTitled: getTitle(content, target) !== undefined,
                        stacksOf: (buff) => target.buffs[buff]?.stacks ?? 0,
                        give: (buff, stacks) => giveBuff(content, target, buff, source, { stacks }),
                        take: (buff, stacks) => takeBuff(target, buff, stacks),
                        strike: (radius, all) => strike(target, source, type, radius, all),
                    },
                    amount,
                );
            }
        },
    };
}
