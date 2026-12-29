import {
    getMaxHealth,
    getRadius,
    getSkillSpeed,
    getVesselSize,
    isBoss,
} from '../../sim/actorStats.ts';
import type { Area } from '../../sim/area.ts';
import { touches } from '../../sim/area.ts';
import { TICK_RATE } from '../../sim/config.ts';
import type { Content, SkillDef } from '../../sim/content.ts';
import { getActorDef, getSkillDef, isPlayer } from '../../sim/content.ts';
import type { EventOf, SimEvent } from '../../sim/events.ts';
import type { Ground } from '../../sim/ground.ts';
import type { Rng } from '../../sim/rng.ts';
import { getNextFloat } from '../../sim/rng.ts';
import { getNextSkill, getSkillIn, hasNeeds, isReady } from '../../sim/skills.ts';
import type { Actor, ActorInput, SkillSlot, Vec2, World } from '../../sim/world.ts';

// Someone who plays through a rift by themselves: they go up to whoever is closest, use all of their skills, and step out
// of what they are warned of, if they notice it in time. They are no better at it than people are.

/** How often they notice that they stand where something is about to land, and how soon they react, in seconds. */
export interface Attention {
    /** Of an attack with a warning, from 0 to 1. */
    notices: number;
    /** Of what flies at them without one. */
    noticesSudden: number;
    reacts: readonly [least: number, most: number];
}

/** Something that is about to land. */
interface Danger {
    /** Tells those of one source apart, and is the same for what takes the place of another. */
    key: string;
    by: number;
    getArea: () => Area;
    /** The last tick in which it hurts. */
    until: number;
    isSudden: boolean;
    /** The tick from which on they get out of it, or never. */
    reactsAt?: number;
}

/** What they stay clear of an edge by, in world units. */
const MARGIN = 0.35;
/** Below this share of their health they look after themselves first. */
const HURT = 0.7;
/** From this share of a full resource on they spend it. */
const FULL = 0.9;
/** Anyone within this distance is part of the fight. */
const NEAR = 12;
/** Those who play together stay within this distance. */
const TOGETHER = 13;
/** How often they look for someone else to attack, in ticks. */
const LOOKS_EVERY = 20;
const SLOTS: readonly SkillSlot[] = [1, 2, 3, 4];
/** Closer than this share of their own reach, they back off from someone. */
const BACKS_OFF = 0.65;
const DIRECTIONS = 16;
const STILL: Vec2 = { x: 0, y: 0 };

const between = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** Whether nothing warns of a skill in time to walk away. */
const isSudden = ({ vfx }: SkillDef, variant?: string): boolean =>
    vfx?.variants?.[variant ?? '']?.isSudden ?? vfx?.isSudden ?? false;

/** How far away a skill gets, also if it is thrown. */
const getReach = ({ area, values }: SkillDef): number =>
    Math.max(area.range, values?.maxThrow ?? 0);

export function createRiftPlayer(
    content: Content,
    world: World,
    me: Actor,
    rng: Rng,
    { notices, noticesSudden, reacts }: Attention,
    /** Whom they go along with. */
    leader?: Actor,
) {
    let dangers: Danger[] = [];
    let target: Actor | undefined;
    let looksAt = 0;
    let isSpending = false;

    const noticeAt = (sudden: boolean): number | undefined => {
        const notes = getNextFloat(rng) < (sudden ? noticesSudden : notices);
        const [least, most] = reacts;
        const after = least + (most - least) * getNextFloat(rng);
        return notes ? world.tick + Math.round(after * TICK_RATE) : undefined;
    };
    const add = (danger: Omit<Danger, 'reactsAt'>) => {
        const reactsAt = noticeAt(danger.isSudden);
        dangers.push({ ...danger, ...(reactsAt !== undefined && { reactsAt }) });
    };

    const watchTelegraph = (event: EventOf<'telegraph'>) => {
        const { source, skill, variant, ability, position, follow, radius, slice, seconds } = event;
        const def = getSkillDef(content, skill ?? '');
        const key = `${source} ${ability}`;
        if (event.replaces) dangers = dangers.filter((one) => one.key !== key);
        if (seconds <= 0) return;
        const followed = world.actors.find(({ id }) => id === follow);
        const { facing, arc } = slice ?? { facing: 0, arc: Math.PI * 2 };
        add({
            ...{ key, by: source, isSudden: isSudden(def, variant) },
            getArea: () => ({
                position: followed?.position ?? position,
                facing,
                range: radius,
                arc,
            }),
            until: world.tick + seconds * TICK_RATE,
        });
    };
    /** Those in the middle of a wind-up that shows where it goes, by id. */
    let windingUp = new Set<number>();
    const watchWindUps = () => {
        const now = new Set<number>();
        for (const user of world.actors) {
            const { id, action } = user;
            if (!action || action.executed || isPlayer(content, user)) continue;
            const { vfx, windup, area, carries } = getSkillDef(content, action.skill);
            if (vfx?.windup !== 'area') continue;
            now.add(id);
            const pace = getSkillSpeed(content, user, 'heard', action.skill);
            const lands = world.tick + (windup * TICK_RATE - action.elapsed) / pace;
            // Whoever is carried along hurts all the way.
            const seconds = carries?.by === 'dash' ? area.range / carries.speed(0, {}) : 0;
            const key = `${id} ${action.skill}`;
            const until = lands + seconds * TICK_RATE;
            if (windingUp.has(id)) {
                // They see it go back if a hit sets it back.
                for (const danger of dangers) if (danger.key === key) danger.until = until;
                continue;
            }
            const position = { ...user.position };
            const range = area.range + (area.width === undefined ? 0 : getRadius(content, user));
            add({
                ...{ key, by: id, isSudden: false },
                // It turns along with its user, and they see it do that.
                getArea: () => ({ ...area, position, facing: user.facing, range }),
                until,
            });
        }
        windingUp = now;
    };

    const isEnemy = (actor: Actor) =>
        actor.health > 0 && getActorDef(content, actor).team === 'monsters';

    const look = (ground: Ground): Actor | undefined => {
        const from = leader && leader.health > 0 ? leader : me;
        const enemies = world.actors
            .filter((one) => isEnemy(one) && !getActorDef(content, one).invulnerable)
            .map((one) => ({ one, distance: between(one.position, from.position) }))
            .sort((a, b) => a.distance - b.distance);
        // The boss comes last, unless it is awake.
        const others = enemies.filter(({ one }) => !isBoss(content, one) || !one.asleep);
        let best: { one: Actor; distance: number } | undefined;
        for (const { one, distance } of others.length > 0 ? others : enemies) {
            if (best && distance >= best.distance) break;
            const way = ground.route(me.position, one.position, getRadius(content, me));
            // Longer ones have no route.
            const far = way?.distance ?? distance + 100;
            if (!best || far < best.distance) best = { one, distance: far };
        }
        return best?.one;
    };

    const findClosest = (): Actor | undefined => {
        const awake = world.actors.filter((one) => isEnemy(one) && !one.asleep);
        return awake.sort(
            (a, b) => between(a.position, me.position) - between(b.position, me.position),
        )[0];
    };

    /** The closest place out of everything they know of, and how far it is. */
    const findSafety = (known: readonly Danger[], ground: Ground) => {
        const radius = getRadius(content, me) + MARGIN;
        const areas = known.map(({ getArea }) => getArea());
        for (let far = 0.5; far <= 8; far += 0.5)
            for (let index = 0; index < DIRECTIONS; index++) {
                const angle = (index / DIRECTIONS) * Math.PI * 2;
                const direction = { x: Math.cos(angle), y: Math.sin(angle) };
                const spot = {
                    x: me.position.x + direction.x * far,
                    y: me.position.y + direction.y * far,
                };
                if (areas.some((area) => touches(area, spot, radius))) continue;
                const way = ground.route(me.position, spot, getRadius(content, me));
                if (way?.direct) return { direction, far };
            }
        return undefined;
    };

    const getOut = (ground: Ground): ActorInput | undefined => {
        const radius = getRadius(content, me) + MARGIN;
        const known = dangers.filter(({ reactsAt = Infinity }) => reactsAt <= world.tick);
        const inside = known.filter(({ getArea }) => touches(getArea(), me.position, radius));
        if (inside.length === 0) return undefined;
        const way = findSafety(known, ground);
        if (!way) return undefined;
        const { direction, far } = way;
        const left = (Math.min(...inside.map(({ until }) => until)) - world.tick) / TICK_RATE;
        const { moveSpeed } = getActorDef(content, me);
        const pace = me.action ? 0.5 : 0.9;
        const aim = { x: me.position.x + direction.x * 5, y: me.position.y + direction.y * 5 };
        const isTooLate = far > left * moveSpeed * pace;
        return { move: direction, aim, ...(isTooLate && { skill: 'dodge' as const }) };
    };

    const isUsable = (slot: SkillSlot): SkillDef | undefined => {
        const skill = getSkillIn(content, me, slot);
        // Those of a higher level are refused.
        if (skill === undefined || getNextSkill(content, me, slot) === undefined) return undefined;
        if (!isReady(content, me, skill) || !hasNeeds(content, me, skill)) return undefined;
        return getSkillDef(content, skill);
    };

    const chooseSkill = (distance: number, isFight: boolean): SkillSlot | undefined => {
        const healthLeft = me.health / getMaxHealth(content, me);
        for (const slot of SLOTS) {
            const def = isUsable(slot);
            if (!def) continue;
            if (def.category === 'support') {
                const isWanted = def.shines?.({
                    stacksOf: (buff) => me.buffs[buff]?.stacks ?? 0,
                    healthLeft,
                });
                if (isWanted || (healthLeft < HURT && isFight) || healthLeft < 0.5) return slot;
            } else if (isFight && def.category === 'offense' && distance <= getReach(def))
                return slot;
        }
        if (!isFight) return undefined;
        const spender = isUsable('secondary');
        const { vessel, ties } = getActorDef(content, me);
        const names = ties ? [ties.out] : (vessel?.buffs ?? []);
        const has = names.reduce((sum, name) => sum + (me.buffs[name]?.stacks ?? 0), 0);
        const size = getVesselSize(content, me) ?? 0;
        isSpending = spender !== undefined && (isSpending || has >= size * FULL);
        return isSpending ? 'secondary' : 0;
    };

    return {
        /** Hears of everything that happened in a tick. */
        watch(events: readonly SimEvent[]): void {
            dangers = dangers.filter(
                ({ until, by }) =>
                    until >= world.tick - 2 &&
                    world.actors.some(({ id }) => id === by || until > world.tick),
            );
            for (const event of events) {
                if (event.type === 'cancel')
                    dangers = dangers.filter(
                        ({ key }) => key !== `${event.source} ${event.ability}`,
                    );
                if (event.type !== 'telegraph' || event.kind in (content.classes ?? {})) continue;
                watchTelegraph(event);
            }
            watchWindUps();
        },

        decide(ground: Ground): ActorInput {
            const still = { move: STILL, aim: { ...me.position } };
            if (me.health <= 0) return still;
            const out = getOut(ground);
            if (out) return out;
            if (!target || target.health <= 0 || world.tick >= looksAt) {
                target = look(ground);
                looksAt = world.tick + LOOKS_EVERY;
            }
            if (!target) return still;
            const treat = world.plainEntities.find(
                ({ kind, position }) =>
                    content.entities?.[kind]?.treat && between(position, me.position) < 7,
            );
            const isHurt = me.health < getMaxHealth(content, me) * 0.85;
            const lags =
                leader && leader.health > 0 && between(leader.position, me.position) > TOGETHER;
            const goal = treat && isHurt ? treat : lags ? leader : target;
            const way = ground.route(me.position, goal.position, getRadius(content, me));
            const aim = { ...target.position };
            const distance = between(me.position, target.position);
            const sees = ground.sees(me.position, target.position, getRadius(content, target));
            const isFight = !target.asleep && distance < NEAR && sees;
            const builder = getSkillDef(content, getSkillIn(content, me, 0) ?? '');
            const reach = builder.area.range * 0.75 + getRadius(content, target);
            const inReach = sees && distance <= reach;
            const skill = chooseSkill(distance, isFight || inReach);
            const uses = skill !== undefined && (inReach || skill !== 0) && { skill };
            if (!way) return { ...still, aim, ...uses };
            if (goal !== target || !inReach) return { move: way.direction, aim, ...uses };
            // Everyone reaches further than most monsters, so they back off from whoever comes close.
            const closest = findClosest();
            const gap = closest ? between(closest.position, me.position) : Infinity;
            const away = closest
                ? {
                      x: (me.position.x - closest.position.x) / Math.max(0.01, gap),
                      y: (me.position.y - closest.position.y) / Math.max(0.01, gap),
                  }
                : STILL;
            const isFree =
                gap < builder.area.range * BACKS_OFF &&
                ground.route(
                    me.position,
                    { x: me.position.x + away.x * 1.5, y: me.position.y + away.y * 1.5 },
                    getRadius(content, me),
                )?.direct;
            return { move: isFree ? away : STILL, aim, ...uses };
        },
    };
}
