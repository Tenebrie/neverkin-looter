import { getRadius } from '../../sim/actorStats.ts';
import { toTicks } from '../../sim/config.ts';
import type { Content } from '../../sim/content.ts';
import { getSkillDef } from '../../sim/content.ts';
import { getEntityDef } from '../../sim/entities.ts';
import type { EventOf, SimEvent } from '../../sim/events.ts';
import type { EffectStyle, EffectView } from '../render/renderer.ts';
import type { ActorsById } from './actorsById.ts';
import type { RecentHits } from './recentHits.ts';
import { createPlainTheme, getActorColor, getSkillVfx } from './skillVfx.ts';

const HIT_THEME = { hot: 0xffffff, main: 0xffc27a, deep: 0xff5a1c };
const TRAVEL_THEME = { hot: 0xeafcff, main: 0x58b4ff, deep: 0x2038c0 };

/** An effect that an event sets off. Without an arc it goes all around. */
export interface NewEffect extends Pick<EffectView, 'theme' | 'position' | 'radius'> {
    style: EffectStyle;
    facing?: number;
    arc?: number;
    /** An actor to move along with, and for how many ticks. */
    follow?: { actor: number; ticks: number };
}

/** What every kind of event looks like. */
export function describeEventEffects(
    content: Content,
    event: SimEvent,
    actors: ActorsById,
    hits: RecentHits,
): NewEffect[] {
    switch (event.type) {
        case 'skill':
            return describeSkill(content, event, actors);
        case 'hit':
            return describeHit(event, actors, hits);
        case 'explosion':
            return describeExplosion(content, event, actors);
        case 'death':
            return describeDeath(content, event, actors, hits);
        case 'use': {
            const use = getEntityDef(content, event.kind).vfx?.use;
            return use ? [{ ...use, position: event.position }] : [];
        }
        case 'shatter': {
            const actor = actors.get(event.actor);
            const theme = content.damageTypes?.[event.damageType].theme;
            if (!actor || !theme) return [];
            const radius = getRadius(content, actor);
            const follow = { actor: actor.id, ticks: 30 };
            return [{ style: 'shatter', theme, position: actor.position, radius, follow }];
        }
        case 'travel':
            return [event.from, event.to].map((position) => ({
                style: 'warp',
                theme: TRAVEL_THEME,
                position,
                radius: 0.9,
            }));
        // Those two are warnings, see `warnings.ts`.
        case 'telegraph':
        case 'cancel':
        // This one only asks our player where they are.
        case 'incoming':
            return [];
    }
}

function describeSkill(
    content: Content,
    { actor, kind, skill, position, facing }: EventOf<'skill'>,
    actors: ActorsById,
): NewEffect[] {
    const { area, recovery, evades, channel } = getSkillDef(content, skill);
    const usual = getSkillVfx(content, skill, kind, '', actors.get(actor));
    const buffs = Object.keys(actors.get(actor)?.buffs ?? {});
    const changedBy = buffs.find((buff) => usual.withBuff?.[buff]) ?? '';
    const vfx = { ...usual, ...usual.withBuff?.[changedBy] };

    const { theme } = vfx;
    const shared = { theme, position, facing, radius: area.range, arc: area.arc };
    const effects: NewEffect[] = [];
    if (vfx.cast) {
        const follow = { actor, ticks: toTicks(recovery) };
        effects.push({ ...shared, style: vfx.cast, ...(vfx.castFollows && { follow }) });
    }
    // That of a channel lasts for as long as it does, see `lastingEffects.ts`.
    if (vfx.trail && !channel) {
        const follow = { actor, ticks: toTicks(evades ?? recovery) };
        effects.push({ ...shared, style: vfx.trail, follow });
    }
    return effects;
}

function describeHit(
    { target, critical }: EventOf<'hit'>,
    actors: ActorsById,
    hits: RecentHits,
): NewEffect[] {
    const position = actors.get(target)?.position;
    if (!position) return [];
    const radius = critical ? 0.9 : 0.5;
    const facing = hits.directionOf(target);
    return [{ style: 'impact', theme: HIT_THEME, position, facing, radius }];
}

function describeExplosion(
    content: Content,
    { source, skill, kind, variant, damageType, position, radius }: EventOf<'explosion'>,
    actors: ActorsById,
): NewEffect[] {
    const typeDef = damageType && content.damageTypes?.[damageType];
    const { theme, explosion } = typeDef
        ? { theme: typeDef.theme, explosion: typeDef.vfx?.explosion }
        : getSkillVfx(content, skill, kind, variant, actors.get(source));
    return explosion ? [{ style: explosion, theme, position, radius }] : [];
}

function describeDeath(
    content: Content,
    { actor, kind, position }: EventOf<'death'>,
    actors: ActorsById,
    hits: RecentHits,
): NewEffect[] {
    const falling: NewEffect = {
        style: 'death',
        theme: createPlainTheme(getActorColor(content, kind)),
        position,
        facing: hits.directionOf(actor),
        radius: getRadius(content, { kind, buffs: actors.get(actor)?.buffs ?? {} }),
    };
    const special = content.actors[kind]?.vfx?.death;
    return special ? [{ ...special, position }, falling] : [falling];
}
