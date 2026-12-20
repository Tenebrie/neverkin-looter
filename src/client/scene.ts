import { TICK_RATE, toTicks } from '../sim/config.ts';
import type { Content } from '../sim/content.ts';
import { getMaxHealth, getRadius, getSize } from '../sim/actorStats.ts';
import { getActorDef, getBuffDef, getSkillDef } from '../sim/content.ts';
import type { SimEvent } from '../sim/events.ts';
import { getRecoveryProgress, getWindupProgress } from '../sim/skills.ts';
import type { SkillLook } from '../sim/looks.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import type { DamageNumber } from './damageNumbers.ts';
import type {
    ActorView,
    AreaView,
    EffectStyle,
    EffectView,
    ObjectLook,
    View,
} from './render/renderer.ts';
import { createHealthTrails } from './healthTrails.ts';
import { EFFECT_SECONDS } from './render/renderer.ts';

const FLASH_TICKS = toTicks(0.12);
const NUMBER_TICKS = toTicks(0.8);
/** How long a damage number keeps others out of its lane. */
const LANE_TICKS = toTicks(0.4);
/** More at once couldn't be read anyway. */
const MAX_NUMBERS = 150;
/** How high someone flies, and how fast they come down if something ends it early. */
const LIFT = { height: 2.2, fallPerSecond: 9 };
const WARNING_COLOR = 0xff3020;
const TRAVEL_PALETTE = { hot: 0xeafcff, main: 0x58b4ff, deep: 0x2038c0 };

/** An effect that plays out by itself. */
type Moment = Omit<EffectView, 'progress'> & {
    start: number;
    duration: number;
    /** An actor to move along with, and for how many ticks. */
    follow?: { actor: number; ticks: number };
};

type Telegraph = Extract<SimEvent, { type: 'telegraph' }> & {
    id: number;
    start: number;
    /** Where whoever follows the target was last seen. */
    origin?: Vec2 | undefined;
};

/** Decides what to show, for any renderer. Times are in ticks, and may be between two ticks. */
export function createScene(
    content: Content,
    objectLooks: Readonly<Record<string, ObjectLook>> = {},
) {
    const hits = new Map<number, { start: number; direction: number }>();
    let moments: Moment[] = [];
    let numbers: (Omit<DamageNumber, 'progress'> & { start: number; target: number })[] = [];
    let telegraphs: Telegraph[] = [];
    /** Everyone's position when last shown. Events about them may come after they are gone. */
    let seen = new Map<number, Pick<Actor, 'kind' | 'position' | 'buffs'>>();
    const healthTrails = createHealthTrails();
    const charges = new Map<number, number>();
    /** The trail of everyone who keeps using a skill. */
    const trails = new Map<number, number>();
    /** The effect for every mark on an actor, by both their names. */
    let marks = new Map<string, number>();
    /** Everyone above the ground. */
    const lifts = new Map<number, { start: number; height: number; at: number }>();
    let nextEffectId = 1;

    const colorOf = (kind: string) => content.actors[kind]?.look?.color ?? 0xffffff;
    const plain = (kind: string): SkillLook => {
        const color = colorOf(kind);
        return {
            palette: { hot: 0xffffff, main: color, deep: color },
            windup: 'area',
            cast: 'slash',
            explosion: 'fire',
        };
    };
    const lookOf = (skill: string | undefined, kind: string, variant = ''): SkillLook => {
        const look = content.skills[skill ?? '']?.look ?? plain(kind);
        return { ...look, ...look.variants?.[variant] };
    };

    const play = (
        style: EffectStyle | undefined,
        start: number,
        effect: Pick<Moment, 'palette' | 'position' | 'radius'> & Partial<Moment>,
    ) => {
        if (!style) return;
        const duration = toTicks(EFFECT_SECONDS[style]);
        const id = nextEffectId++;
        moments.push({ facing: 0, arc: Math.PI * 2, ...effect, id, style, start, duration });
    };

    /** The first lane without a recent damage number on the same target. */
    const freeLane = (target: number, time: number): number => {
        const taken = new Set(
            numbers
                .filter((other) => other.target === target && time - other.start < LANE_TICKS)
                .map(({ lane }) => lane),
        );
        let lane = 0;
        while (taken.has(lane)) lane++;
        return lane;
    };

    /** How high an actor is. Buffs of others come without their time, so it is measured here. */
    const getLift = ({ id, buffs }: Actor, time: number): number => {
        const before = lifts.get(id);
        const buff = Object.keys(buffs).find((name) => getBuffDef(content, name).look?.lifts);
        if (buff === undefined && !before) return 0;
        const { start, height: last, at } = before ?? { start: time, height: 0, at: time };
        const ticks = toTicks(buff === undefined ? 1 : (getBuffDef(content, buff).seconds ?? 1));
        const height =
            buff === undefined
                ? last - ((time - at) / TICK_RATE) * LIFT.fallPerSecond
                : Math.sin(Math.PI * Math.min(1, (time - start) / ticks)) * LIFT.height;
        if (height <= 0 && buff === undefined) lifts.delete(id);
        else lifts.set(id, { start, height, at: time });
        return Math.max(0, height);
    };

    const getTint = ({ buffs }: Actor): number | undefined => {
        for (const name in buffs) {
            const tint = content.buffs?.[name]?.look?.tint;
            if (tint !== undefined) return tint;
        }
        return undefined;
    };

    /** Fills up as the attack comes closer. Red means it can hurt us. */
    const warning = (
        kind: string,
        skill: string | undefined,
        area: Pick<AreaView, 'position' | 'facing' | 'radius' | 'arc'>,
        progress: number,
        variant?: string,
    ): AreaView[] => {
        const isDanger = getActorDef(content, kind).team === 'monsters';
        const look = lookOf(skill, kind, variant);
        const color = isDanger ? WARNING_COLOR : (look.warning ?? look.palette.main);
        // Our own may overlap a lot, and matter less than what can hurt us.
        const strength = isDanger ? 1 : 1 / Math.sqrt(Math.max(1, telegraphs.length));
        return [
            { ...area, color, opacity: 0.2 * strength },
            { ...area, color, opacity: 0.35 * strength, radius: area.radius * progress },
        ];
    };

    return {
        /** `self` is our own player. */
        record(events: readonly SimEvent[], time: number, self?: number): void {
            for (const event of events) {
                if (event.type === 'hit') {
                    const target = seen.get(event.target);
                    const position = target?.position;
                    const from = seen.get(event.source)?.position ?? position;
                    const direction =
                        position && from ? Math.atan2(position.y - from.y, position.x - from.x) : 0;
                    hits.set(event.target, { start: time, direction });
                    if (!position) continue;
                    const { critical = false } = event;
                    const dealt = event.source === self ? 'own' : 'friend';
                    // Every hit would be too much to look at.
                    if (critical || event.target === self) {
                        numbers.push({
                            target: event.target,
                            lane: freeLane(event.target, time),
                            amount: event.amount,
                            kind: event.target === self ? 'taken' : dealt,
                            position: { ...position },
                            height: getActorDef(content, target.kind).look?.height ?? 1,
                            start: time,
                        });
                    }
                    const palette = { hot: 0xffffff, main: 0xffc27a, deep: 0xff5a1c };
                    play('impact', time, {
                        palette,
                        position,
                        facing: direction,
                        radius: critical ? 0.9 : 0.5,
                    });
                } else if (event.type === 'skill') {
                    const { area, recovery, evades, channel } = getSkillDef(content, event.skill);
                    const { range, arc } = area;
                    const look = lookOf(event.skill, event.kind);
                    const had = Object.keys(seen.get(event.actor)?.buffs ?? {});
                    const change = had.find((buff) => look.withBuff?.[buff]);
                    const { palette, cast, castFollows, trail } = {
                        ...look,
                        ...look.withBuff?.[change ?? ''],
                    };
                    const { position, facing, actor } = event;
                    const effect = { palette, position, facing, radius: range, arc };
                    play(cast, time, {
                        ...effect,
                        ...(castFollows && { follow: { actor, ticks: toTicks(recovery) } }),
                    });
                    // That of a channel lasts for as long as it does, see `view`.
                    play(channel ? undefined : trail, time, {
                        ...effect,
                        follow: { actor, ticks: toTicks(evades ?? recovery) },
                    });
                } else if (event.type === 'explosion') {
                    const { palette, explosion } = lookOf(event.skill, event.kind, event.variant);
                    play(explosion, time, {
                        palette,
                        position: event.position,
                        radius: event.radius,
                    });
                } else if (event.type === 'telegraph') {
                    telegraphs.push({ ...event, id: nextEffectId++, start: time });
                } else if (event.type === 'cancel') {
                    telegraphs = telegraphs.filter(
                        ({ source, ability }) =>
                            source !== event.source || ability !== event.ability,
                    );
                } else if (event.type === 'travel') {
                    for (const position of [event.from, event.to]) {
                        play('warp', time, { palette: TRAVEL_PALETTE, position, radius: 0.9 });
                    }
                } else if (event.type === 'use') {
                    const use = objectLooks[event.kind]?.use;
                    if (use) play(use.style, time, { ...use, position: event.position });
                } else if (event.type === 'death') {
                    const farewell = content.actors[event.kind]?.look?.farewell;
                    if (farewell)
                        play(farewell.effect, time, { ...farewell, position: event.position });
                    const color = colorOf(event.kind);
                    play('death', time, {
                        palette: { hot: 0xffffff, main: color, deep: color },
                        position: event.position,
                        facing: hits.get(event.actor)?.direction ?? 0,
                        radius: getRadius(content, {
                            kind: event.kind,
                            buffs: seen.get(event.actor)?.buffs ?? {},
                        }),
                    });
                }
            }
        },

        /** See `createHealthTrails`. As of the last view. */
        healthTrailOf: (id: number) => healthTrails.of(id),

        damageNumbers(time: number): DamageNumber[] {
            numbers = numbers
                .filter(({ start }) => time - start < NUMBER_TICKS)
                .slice(-MAX_NUMBERS);
            return numbers.map((number) => ({
                ...number,
                progress: Math.max(0, (time - number.start) / NUMBER_TICKS),
            }));
        },

        view(shown: readonly Actor[], focus: Vec2, time: number): Omit<View, 'rift' | 'isInRift'> {
            const remaining = (start: number, duration: number) =>
                Math.min(1, 1 - (time - start) / duration);

            seen = new Map(shown.map((actor) => [actor.id, actor]));
            for (const [id, { start }] of hits) {
                if (remaining(start, FLASH_TICKS) <= 0) hits.delete(id);
            }

            const areas: AreaView[] = [];
            moments = moments.filter(({ start, duration }) => remaining(start, duration) > 0);
            const effects: EffectView[] = moments.map((moment) => {
                const { start, duration, follow, ...effect } = moment;
                // If the actor is gone, stay where it was last seen.
                if (follow && time - start <= follow.ticks)
                    moment.position = seen.get(follow.actor)?.position ?? moment.position;
                const progress = 1 - remaining(start, duration);
                return { ...effect, position: moment.position, progress };
            });

            telegraphs = telegraphs.filter(
                ({ start, seconds }) => remaining(start, seconds * TICK_RATE) > 0,
            );
            for (const telegraph of telegraphs) {
                const { id, source, kind, skill, follow, from, radius, start, seconds } = telegraph;
                // If the actor is gone, stay where it was last seen.
                telegraph.position = seen.get(follow ?? -1)?.position ?? telegraph.position;
                const { position } = telegraph;
                const area = { position, facing: 0, radius, arc: Math.PI * 2 };
                const progress = 1 - remaining(start, seconds * TICK_RATE);
                areas.push(...warning(kind, skill, area, progress, telegraph.variant));

                const { palette, flight, link } = lookOf(skill, kind, telegraph.variant);
                if (follow !== undefined)
                    telegraph.origin = seen.get(source)?.position ?? telegraph.origin;
                // A flight keeps its start, but life flows to wherever its new owner is now.
                const [style, origin] =
                    follow === undefined ? [flight, from] : [link, telegraph.origin];
                if (style && origin)
                    effects.push({ ...area, id, style, palette, origin, progress });
            }

            const healthOf = (actor: Actor) => actor.health / getMaxHealth(content, actor);
            healthTrails.update(
                shown.map((actor) => ({
                    id: actor.id,
                    health: healthOf(actor),
                    maxHealth: getMaxHealth(content, actor),
                })),
                time,
            );
            const nextMarks: typeof marks = new Map();
            for (const actor of shown) {
                const { id, kind, position, buffs, health } = actor;
                if (health <= 0) continue;
                for (const name in buffs) {
                    const look = content.buffs?.[name]?.look;
                    if (!look?.mark) continue;
                    const key = `${id} ${name}`;
                    const effectId = marks.get(key) ?? nextEffectId++;
                    nextMarks.set(key, effectId);
                    const { look: body } = getActorDef(content, kind);
                    effects.push({
                        ...{ id: effectId, style: look.mark, palette: look.palette, position },
                        ...{ facing: 0, arc: Math.PI * 2, progress: 0 },
                        radius: getRadius(content, actor),
                        height: (body?.height ?? 1) * getSize(content, actor),
                    });
                }
            }
            marks = nextMarks;
            const ids = new Set(shown.map(({ id }) => id));
            for (const id of lifts.keys()) if (!ids.has(id)) lifts.delete(id);

            const actors = shown.map((actor): ActorView => {
                const { id, kind, position, facing } = actor;
                const health = healthOf(actor);

                const progress = getWindupProgress(actor, content);
                if (actor.action && progress !== undefined) {
                    const { range, arc } = getSkillDef(content, actor.action.skill).area;
                    const area = { position, facing, radius: range, arc };
                    const { palette, windup, charge } = lookOf(actor.action.skill, kind);
                    if (windup) areas.push(...warning(kind, actor.action.skill, area, progress));
                    if (charge) {
                        const effectId = charges.get(id) ?? nextEffectId++;
                        charges.set(id, effectId);
                        effects.push({ ...area, id: effectId, style: charge, palette, progress });
                    }
                } else {
                    charges.delete(id);
                }

                const used = actor.action?.executed ? actor.action.skill : undefined;
                const { trail, palette } = lookOf(used, kind);
                if (used !== undefined && trail && getSkillDef(content, used).channel) {
                    const effectId = trails.get(id) ?? nextEffectId++;
                    trails.set(id, effectId);
                    const area = { position, facing, radius: 1, arc: Math.PI * 2 };
                    effects.push({ ...area, id: effectId, style: trail, palette, progress: 0 });
                } else {
                    trails.delete(id);
                }

                const hit = hits.get(id);
                const flash = hit === undefined ? 0 : remaining(hit.start, FLASH_TICKS);
                const healthTrail = healthTrails.of(id) ?? health;
                const name = actor.action && lookOf(actor.action.skill, kind).pose;
                const done =
                    progress === undefined ? getRecoveryProgress(actor, content) : progress - 1;
                const lift = getLift(actor, time);
                const size = getSize(content, actor);
                const tint = getTint(actor);
                return {
                    ...{ id, kind, position, facing, health, healthTrail, flash },
                    ...(name && done !== undefined && { pose: { name, progress: done } }),
                    ...(lift > 0 && { lift }),
                    ...(size !== 1 && { size }),
                    ...(tint !== undefined && { tint }),
                };
            });
            return { time: time / TICK_RATE, focus, actors, areas, effects };
        },
    };
}
