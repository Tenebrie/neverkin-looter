import { getRadius, getSize } from '../../sim/actorStats.ts';
import { TICK_RATE } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { getActorDef, getBuffDef, getSkillDef } from '../../sim/content.ts';
import { getArea, getWindupProgress } from '../../sim/skills.ts';
import type { Tie } from '../../sim/ties.ts';
import { getEndPosition, getTieDef } from '../../sim/ties.ts';
import { listWornAffixes } from '../../sim/wornAffixes.ts';
import type { Actor, Vec2 } from '../../sim/world.ts';
import type { EffectView } from '../render/renderer.ts';
import { LEAVE_SECONDS } from '../render/renderer.ts';
import { nameStyle } from './customEffects.ts';
import type { ActorsById } from './actorsById.ts';
import { getHop } from './hops.ts';
import { findSharingNets, getNetHeight } from './sharingNets.ts';
import { createPlainTheme, FULL_CIRCLE, getMarkStrength, getSkillVfx } from './skillVfx.ts';

/** An effect on an actor, and what it is there for. */
interface Cause {
    /** Tells the effects on one actor apart. */
    name: string;
    effect: Omit<EffectView, 'id'>;
}

/** What an actor's buff showed when it was last there. */
interface Leaving {
    actor: number;
    effect: EffectView;
    /** Where it was, as seen from them. */
    offset: Vec2;
    since: number;
}

/** Effects that are there for as long as their cause is, such as a buff, and some for a moment longer. */
export function createLastingEffects(content: Content, createEffectId: () => number) {
    /** The effect for every cause that there was in the last frame. */
    let effectIds = new Map<string, number>();
    /** What was on an actor in the last frame and can go softly, and what is doing so. */
    let staying = new Map<string, Omit<Leaving, 'since'>>();
    let leaving: Leaving[] = [];

    /** Those that are gone since the last frame, each still on whoever had it. */
    const viewLeaving = (actors: ActorsById, time: number, now: typeof staying): EffectView[] => {
        for (const [key, one] of staying) if (!now.has(key)) leaving.push({ ...one, since: time });
        staying = now;
        return leaving.flatMap((one) => {
            const { actor, effect, offset, since } = one;
            const gone = (time - since) / TICK_RATE / (LEAVE_SECONDS[effect.style] ?? 0);
            if (gone >= 1) {
                leaving = leaving.filter((other) => other !== one);
                return [];
            }
            const at = actors.get(actor)?.position;
            const position = at ? { x: at.x + offset.x, y: at.y + offset.y } : effect.position;
            one.effect = { ...effect, position, left: 1 - gone };
            return [one.effect];
        });
    };

    return {
        view(actors: ActorsById, time: number, ties: readonly Tie[] = []): EffectView[] {
            const nextIds: typeof effectIds = new Map();
            const effects: EffectView[] = [];
            const nowStaying: typeof staying = new Map();
            for (const actor of actors.values()) {
                for (const { name, effect } of findCauses(content, actor, time)) {
                    const key = `${actor.id} ${name}`;
                    const id = effectIds.get(key) ?? createEffectId();
                    nextIds.set(key, id);
                    effects.push({ ...effect, id });
                    if (LEAVE_SECONDS[effect.style] !== undefined)
                        nowStaying.set(key, {
                            ...{ actor: actor.id, effect: { ...effect, id } },
                            offset: {
                                x: effect.position.x - actor.position.x,
                                y: effect.position.y - actor.position.y,
                            },
                        });
                }
            }
            for (const { name, actor, effect } of findNets(content, actors)) {
                const id = effectIds.get(name) ?? createEffectId();
                nextIds.set(name, id);
                effects.push({ ...effect, id });
                nowStaying.set(name, { actor, effect: { ...effect, id }, offset: { x: 0, y: 0 } });
            }
            effects.push(...viewLeaving(actors, time, nowStaying));
            for (const { name, effect } of findTied(content, actors, time, ties)) {
                const id = effectIds.get(name) ?? createEffectId();
                nextIds.set(name, id);
                effects.push({ ...effect, id });
            }
            effectIds = nextIds;
            return effects;
        },
    };
}

/** To let something new have a lasting effect, add it here. */
const findCauses = (content: Content, actor: Actor, time: number): Cause[] => [
    ...findBuffs(content, actor, time),
    ...findWorn(content, actor, time),
    ...findCharging(content, actor),
    ...findChannel(content, actor),
];

/** The place of something on all of someone. */
function measureActor(content: Content, actor: Actor, time: number) {
    const { position, facing } = actor;
    const tall = (getActorDef(content, actor).model?.height ?? 1) * getSize(content, actor);
    const height = tall + getHop(content, actor, time);
    return { position, facing, radius: getRadius(content, actor), height, arc: FULL_CIRCLE };
}

/** What the things that someone wears show on them while they work, see `WornVfx`. */
function findWorn(content: Content, actor: Actor, time: number): Cause[] {
    if (actor.health <= 0) return [];
    return listWornAffixes(content, actor).flatMap(({ item, id, def }): Cause[] => {
        const { mark, orbit } = def.vfx ?? {};
        const circling = (orbit?.list(actor, time / TICK_RATE) ?? []).map((spot): Cause => {
            const { index, position, height } = spot;
            const { style, theme } = orbit!;
            const shape = { position, height, facing: 0, radius: 0, arc: 0, progress: 1 };
            return { name: `orbit ${item.id} ${index}`, effect: { style, theme, ...shape } };
        });
        if (!mark) return circling;
        const shape = { ...measureActor(content, actor, time), user: actor.id, progress: 1 };
        const slot = Object.entries(actor.inventory?.worn ?? {}).find(
            ([, one]) => one?.id === item.id,
        )?.[0];
        const effect = { ...mark, ...shape, ...(slot !== undefined && { slot }) };
        return [...circling, { name: `worn ${item.id} ${id}`, effect }];
    });
}

function findBuffs(content: Content, actor: Actor, time: number): Cause[] {
    if (actor.health <= 0) return [];
    const shape = measureActor(content, actor, time);
    return Object.entries(actor.buffs).flatMap(([buff, { stacks }]) => {
        const { vfx, theme = createPlainTheme() } = getBuffDef(content, buff);
        const style = vfx?.mark;
        if (!style) return [];
        const progress = getMarkStrength(vfx, stacks);
        return [{ name: `buff ${buff}`, effect: { style, theme, ...shape, progress } }];
    });
}

/** The stars and lines of all who share hits. Each goes softly, on the actor it is on. */
const findNets = (content: Content, actors: ActorsById): (Cause & { actor: number })[] =>
    findSharingNets(content, actors.values()).flatMap(({ buff, theme, members, lines }) => {
        if (getBuffDef(content, buff).vfx?.net === undefined) return [];
        const shape = { theme, facing: 0, arc: 0, progress: 1 };
        const place = (actor: Actor) => ({
            position: actor.position,
            radius: getRadius(content, actor),
            height: getNetHeight(content, actor),
        });
        return [
            ...members.map((actor) => ({
                name: `${actor.id} net ${buff}`,
                actor: actor.id,
                effect: { style: 'netStar' as const, ...shape, ...place(actor) },
            })),
            ...lines.flatMap((line) => {
                // The same one, whichever end was found first.
                const [from, to] = line.map((index) => members[index]!).sort((a, b) => a.id - b.id);
                if (!from || !to) return [];
                const ends = {
                    ...{ origin: from.position, originHeight: getNetHeight(content, from) },
                    ...place(to),
                };
                return [
                    {
                        name: `${from.id} ${to.id} net ${buff}`,
                        actor: to.id,
                        effect: { style: 'netLine' as const, ...shape, ...ends },
                    },
                ];
            }),
        ];
    });

/** Where a ribbon hangs from whoever wears it, and where it holds on to someone or lies. */
const TIE_HEIGHTS = { owner: 0.95, held: 1, ground: 0.06, partner: 1.25 };

/** What ties actors to each other or to the ground. */
function findTied(
    content: Content,
    actors: ActorsById,
    time: number,
    ties: readonly Tie[],
): Cause[] {
    return ties.flatMap((tie) => {
        const { theme, vfx } = getTieDef(content, tie.kind);
        const findActor = (id: number) => actors.get(id);
        const origin = getEndPosition(content, tie, tie.from, time, findActor);
        const position = getEndPosition(content, tie, tie.to, time, findActor);
        if (!origin || !position) return [];
        const isOnGround = 'spot' in tie.to;
        const isPartner = isOnGround && 'partner' in vfx && vfx.partner === true;
        const height = isPartner
            ? TIE_HEIGHTS.partner
            : isOnGround
              ? TIE_HEIGHTS.ground
              : TIE_HEIGHTS.held;
        const progress = Math.min(1, Math.max(0, (time - tie.since) / (tie.until - tie.since)));
        const facing = Math.atan2(origin.y - position.y, origin.x - position.x);
        const shape = { theme, position, origin, facing, radius: 1, height, arc: 0, progress };
        const name = `tie ${tie.id}`;
        return [
            { name, effect: { style: vfx.style, ...shape } },
            ...(isPartner
                ? [{ name: `${name} partner`, effect: { style: 'partner' as const, ...shape } }]
                : []),
        ];
    });
}

/** While a skill winds up. */
function findCharging(content: Content, actor: Actor): Cause[] {
    const { action, kind, position, facing } = actor;
    const progress = getWindupProgress(actor, content);
    if (!action || progress === undefined) return [];
    const { charge: style, theme } = getSkillVfx(content, action.skill, kind, '', actor);
    if (!style) return [];
    const { range: radius, arc = 0 } = getArea(content, actor, action.skill);
    return [{ name: 'charge', effect: { style, theme, position, facing, radius, arc, progress } }];
}

/** While a channel is kept up. */
function findChannel(content: Content, actor: Actor): Cause[] {
    const { action, kind, position, facing } = actor;
    if (!action?.executed || !getSkillDef(content, action.skill).channel) return [];
    const { trail, theme } = getSkillVfx(content, action.skill, kind, '', actor);
    if (!trail) return [];
    const style = nameStyle(content, action.skill, trail);
    const { range: radius } = getArea(content, actor, action.skill);
    const shape = { position, facing, radius, arc: FULL_CIRCLE };
    return [{ name: 'channel', effect: { style, theme, ...shape, progress: 0 } }];
}
