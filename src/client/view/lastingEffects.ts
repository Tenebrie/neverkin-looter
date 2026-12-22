import { getRadius, getSize } from '../../sim/actorStats.ts';
import type { Content } from '../../sim/content.ts';
import { getActorDef, getBuffDef, getSkillDef } from '../../sim/content.ts';
import { getWindupProgress } from '../../sim/skills.ts';
import type { Actor } from '../../sim/world.ts';
import type { EffectView } from '../render/renderer.ts';
import type { ActorsById } from './actorsById.ts';
import { getHop } from './hops.ts';
import { createPlainTheme, FULL_CIRCLE, getMarkStrength, getSkillVfx } from './skillVfx.ts';

/** An effect on an actor, and what it is there for. */
interface Cause {
    /** Tells the effects on one actor apart. */
    name: string;
    effect: Omit<EffectView, 'id'>;
}

/** Effects that are there for as long as their cause is, such as a buff. */
export function createLastingEffects(content: Content, createEffectId: () => number) {
    /** The effect for every cause that there was in the last frame. */
    let effectIds = new Map<string, number>();

    return {
        view(actors: ActorsById, time: number): EffectView[] {
            const nextIds: typeof effectIds = new Map();
            const effects: EffectView[] = [];
            for (const actor of actors.values()) {
                for (const { name, effect } of findCauses(content, actor, time)) {
                    const key = `${actor.id} ${name}`;
                    const id = effectIds.get(key) ?? createEffectId();
                    nextIds.set(key, id);
                    effects.push({ ...effect, id });
                }
            }
            effectIds = nextIds;
            return effects;
        },
    };
}

/** To let something new have a lasting effect, add it here. */
const findCauses = (content: Content, actor: Actor, time: number): Cause[] => [
    ...findBuffs(content, actor, time),
    ...findCharging(content, actor),
    ...findChannel(content, actor),
];

function findBuffs(content: Content, actor: Actor, time: number): Cause[] {
    if (actor.health <= 0) return [];
    const { position, kind } = actor;
    const tall = (getActorDef(content, kind).model?.height ?? 1) * getSize(content, actor);
    const height = tall + getHop(content, actor, time);
    const radius = getRadius(content, actor);
    return Object.entries(actor.buffs).flatMap(([buff, { stacks }]) => {
        const { vfx, theme = createPlainTheme() } = getBuffDef(content, buff);
        const style = vfx?.mark;
        if (!style) return [];
        const shape = { position, facing: 0, radius, height, arc: FULL_CIRCLE };
        const progress = getMarkStrength(vfx, stacks);
        return [{ name: `buff ${buff}`, effect: { style, theme, ...shape, progress } }];
    });
}

/** While a skill winds up. */
function findCharging(content: Content, actor: Actor): Cause[] {
    const { action, kind, position, facing } = actor;
    const progress = getWindupProgress(actor, content);
    if (!action || progress === undefined) return [];
    const { charge: style, theme } = getSkillVfx(content, action.skill, kind, '', actor);
    if (!style) return [];
    const { range: radius, arc } = getSkillDef(content, action.skill).area;
    return [{ name: 'charge', effect: { style, theme, position, facing, radius, arc, progress } }];
}

/** While a channel is kept up. */
function findChannel(content: Content, actor: Actor): Cause[] {
    const { action, kind, position, facing } = actor;
    if (!action?.executed || !getSkillDef(content, action.skill).channel) return [];
    const { trail: style, theme } = getSkillVfx(content, action.skill, kind, '', actor);
    if (!style) return [];
    const shape = { position, facing, radius: 1, arc: FULL_CIRCLE };
    return [{ name: 'channel', effect: { style, theme, ...shape, progress: 0 } }];
}
