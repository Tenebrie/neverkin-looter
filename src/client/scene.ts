import { TICK_RATE, toTicks } from '../sim/config.ts';
import type { Content } from '../sim/content.ts';
import { actorDef, skillDef } from '../sim/content.ts';
import type { SimEvent } from '../sim/events.ts';
import { windupProgress } from '../sim/skills.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import type {
  ActorView,
  AreaView,
  EffectStyle,
  EffectView,
  Look,
  ObjectLook,
  SkillLook,
  View,
} from './render/renderer.ts';
import { EFFECT_SECONDS } from './render/renderer.ts';

const FLASH_TICKS = toTicks(0.12);
const WARNING_COLOR = 0xff3020;
const TRAVEL_PALETTE = { hot: 0xeafcff, main: 0x58b4ff, deep: 0x2038c0 };

/** An effect that plays out by itself. */
type Moment = Omit<EffectView, 'progress'> & { start: number; duration: number };

type Telegraph = Extract<SimEvent, { type: 'telegraph' }> & {
  id: number;
  start: number;
  /** Where something has to fly from to get here. */
  origin: Vec2;
};

/** Decides what to show, for any renderer. Times are in ticks, and may be between two ticks. */
export function createScene(
  content: Content,
  looks: Readonly<Record<string, Look>>,
  skillLooks: Readonly<Record<string, SkillLook>> = {},
  objectLooks: Readonly<Record<string, ObjectLook>> = {},
) {
  const hits = new Map<number, { start: number; direction: number }>();
  let moments: Moment[] = [];
  let telegraphs: Telegraph[] = [];
  /** Everyone's position when last shown. Events about them may come after they are gone. */
  let seen = new Map<number, Vec2>();
  /** Where each actor last used a skill, or something they threw last landed. */
  const launches = new Map<number, Vec2>();
  const charges = new Map<number, number>();
  let nextEffectId = 1;

  const colorOf = (kind: string) => looks[kind]?.color ?? 0xffffff;
  const plain = (kind: string): SkillLook => {
    const color = colorOf(kind);
    return {
      palette: { hot: 0xffffff, main: color, deep: color },
      windup: 'area',
      cast: 'slash',
      explosion: 'fire',
    };
  };
  const lookOf = (skill: string | undefined, kind: string) =>
    skillLooks[skill ?? ''] ?? plain(kind);

  const play = (
    style: EffectStyle | undefined,
    start: number,
    effect: Pick<EffectView, 'palette' | 'position' | 'radius'> & Partial<EffectView>,
  ) => {
    if (!style) return;
    const duration = toTicks(EFFECT_SECONDS[style]);
    const id = nextEffectId++;
    moments.push({ facing: 0, arc: Math.PI * 2, ...effect, id, style, start, duration });
  };

  /** Fills up as the attack comes closer. Red means it can hurt us. */
  const warning = (
    kind: string,
    skill: string | undefined,
    area: Pick<AreaView, 'position' | 'facing' | 'radius' | 'arc'>,
    progress: number,
  ): AreaView[] => {
    const isDanger = actorDef(content, kind).team === 'monsters';
    const look = lookOf(skill, kind);
    const color = isDanger ? WARNING_COLOR : (look.warning ?? look.palette.main);
    // Our own may overlap a lot, and matter less than what can hurt us.
    const strength = isDanger ? 1 : 1 / Math.sqrt(Math.max(1, telegraphs.length));
    return [
      { ...area, color, opacity: 0.2 * strength },
      { ...area, color, opacity: 0.35 * strength, radius: area.radius * progress },
    ];
  };

  return {
    record(events: readonly SimEvent[], time: number): void {
      for (const event of events) {
        if (event.type === 'hit') {
          const position = seen.get(event.target);
          const from = seen.get(event.source) ?? position;
          const direction =
            position && from ? Math.atan2(position.y - from.y, position.x - from.x) : 0;
          hits.set(event.target, { start: time, direction });
          if (!position) continue;
          const palette = { hot: 0xffffff, main: 0xffc27a, deep: 0xff5a1c };
          play('impact', time, { palette, position, facing: direction, radius: 0.5 });
        } else if (event.type === 'skill') {
          const { range, arc } = skillDef(content, event.skill).area;
          const { palette, cast } = lookOf(event.skill, event.kind);
          const { position, facing } = event;
          launches.set(event.actor, position);
          play(cast, time, { palette, position, facing, radius: range, arc });
        } else if (event.type === 'explosion') {
          const { palette, explosion } = lookOf(event.skill, event.kind);
          play(explosion, time, { palette, position: event.position, radius: event.radius });
        } else if (event.type === 'telegraph') {
          const origin = launches.get(event.source) ?? event.position;
          if (event.follow === undefined) launches.set(event.source, event.position);
          telegraphs.push({ ...event, id: nextEffectId++, start: time, origin });
        } else if (event.type === 'cancel') {
          telegraphs = telegraphs.filter(
            ({ source, ability }) => source !== event.source || ability !== event.ability,
          );
        } else if (event.type === 'travel') {
          for (const position of [event.from, event.to]) {
            play('warp', time, { palette: TRAVEL_PALETTE, position, radius: 0.9 });
          }
        } else if (event.type === 'use') {
          const use = objectLooks[event.kind]?.use;
          if (use) play(use.style, time, { ...use, position: event.position });
        } else if (event.type === 'death') {
          const color = colorOf(event.kind);
          play('death', time, {
            palette: { hot: 0xffffff, main: color, deep: color },
            position: event.position,
            facing: hits.get(event.actor)?.direction ?? 0,
            radius: actorDef(content, event.kind).radius,
          });
        }
      }
    },

    view(shown: readonly Actor[], focus: Vec2, time: number): Omit<View, 'rift' | 'isInRift'> {
      const remaining = (start: number, duration: number) =>
        Math.min(1, 1 - (time - start) / duration);

      seen = new Map(shown.map(({ id, position }) => [id, position]));
      for (const id of launches.keys()) if (!seen.has(id)) launches.delete(id);
      for (const [id, { start }] of hits) {
        if (remaining(start, FLASH_TICKS) <= 0) hits.delete(id);
      }

      const areas: AreaView[] = [];
      moments = moments.filter(({ start, duration }) => remaining(start, duration) > 0);
      const effects: EffectView[] = moments.map(({ start, duration, ...effect }) => ({
        ...effect,
        progress: 1 - remaining(start, duration),
      }));

      telegraphs = telegraphs.filter(
        ({ start, seconds }) => remaining(start, seconds * TICK_RATE) > 0,
      );
      for (const telegraph of telegraphs) {
        const { id, source, kind, skill, follow, radius, start, seconds } = telegraph;
        // If the actor is gone, stay where it was last seen.
        telegraph.position = seen.get(follow ?? -1) ?? telegraph.position;
        const { position } = telegraph;
        const area = { position, facing: 0, radius, arc: Math.PI * 2 };
        const progress = 1 - remaining(start, seconds * TICK_RATE);
        areas.push(...warning(kind, skill, area, progress));

        const { palette, flight, link } = lookOf(skill, kind);
        const style = follow === undefined ? flight : link;
        if (!style) continue;
        // A flight keeps its start, but life flows to wherever its new owner is now.
        if (follow !== undefined) telegraph.origin = seen.get(source) ?? telegraph.origin;
        effects.push({ ...area, id, style, palette, origin: telegraph.origin, progress });
      }

      const actors = shown.map((actor): ActorView => {
        const { id, kind, position, facing, health } = actor;
        const def = actorDef(content, kind);

        const progress = windupProgress(actor, content);
        if (actor.action && progress !== undefined) {
          const { range, arc } = skillDef(content, actor.action.skill).area;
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

        const hit = hits.get(id);
        const flash = hit === undefined ? 0 : remaining(hit.start, FLASH_TICKS);
        return { id, kind, position, facing, health: health / def.maxHealth, flash };
      });
      return { time: time / TICK_RATE, focus, actors, areas, effects };
    },
  };
}
