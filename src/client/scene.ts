import { TICK_RATE, toTicks } from '../sim/config.ts';
import type { Content } from '../sim/content.ts';
import { actorDef, skillDef } from '../sim/content.ts';
import type { SimEvent } from '../sim/events.ts';
import { windupProgress } from '../sim/skills.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import type { ActorView, AreaView, Look, View } from './render/renderer.ts';

const FLASH_TICKS = toTicks(0.12);
const SWING_TICKS = toTicks(0.15);
const EXPLOSION_TICKS = toTicks(0.3);
const DEATH_TICKS = toTicks(0.3);
const WARNING_COLOR = 0xff3020;

/** An area that fades out. */
type Fade = Omit<AreaView, 'opacity'> & { start: number; duration: number };

type Telegraph = Extract<SimEvent, { type: 'telegraph' }> & { start: number };

/** Decides what to show, for any renderer. Times are in ticks, and may be between two ticks. */
export function createScene(content: Content, looks: Readonly<Record<string, Look>>) {
  const hits = new Map<number, number>();
  let fades: Fade[] = [];
  let telegraphs: Telegraph[] = [];
  const colorOf = (kind: string) => looks[kind]?.color ?? 0xffffff;

  /** Fills up as the attack comes closer. Red means it can hurt us. */
  const warning = (
    kind: string,
    area: Pick<AreaView, 'position' | 'facing' | 'radius' | 'arc'>,
    progress: number,
  ): AreaView[] => {
    const color = actorDef(content, kind).team === 'monsters' ? WARNING_COLOR : colorOf(kind);
    return [
      { ...area, color, opacity: 0.2 },
      { ...area, color, opacity: 0.35, radius: area.radius * progress },
    ];
  };

  return {
    record(events: readonly SimEvent[], time: number): void {
      for (const event of events) {
        if (event.type === 'hit') {
          hits.set(event.target, time);
        } else if (event.type === 'skill') {
          const { range, arc } = skillDef(content, event.skill).area;
          fades.push({
            position: event.position,
            facing: event.facing,
            radius: range,
            arc,
            color: colorOf(event.kind),
            start: time,
            duration: SWING_TICKS,
          });
        } else if (event.type === 'explosion') {
          fades.push({
            position: event.position,
            facing: 0,
            radius: event.radius,
            arc: Math.PI * 2,
            color: colorOf(event.kind),
            start: time,
            duration: EXPLOSION_TICKS,
          });
        } else if (event.type === 'telegraph') {
          telegraphs.push({ ...event, start: time });
        } else if (event.type === 'cancel') {
          telegraphs = telegraphs.filter(
            ({ source, ability }) => source !== event.source || ability !== event.ability,
          );
        } else if (event.type === 'death') {
          fades.push({
            position: event.position,
            facing: 0,
            radius: actorDef(content, event.kind).radius * 2.5,
            arc: Math.PI * 2,
            color: colorOf(event.kind),
            start: time,
            duration: DEATH_TICKS,
          });
        }
      }
    },

    view(shown: readonly Actor[], focus: Vec2, time: number): View {
      const remaining = (start: number, duration: number) =>
        Math.min(1, 1 - (time - start) / duration);

      for (const [id, start] of hits) if (remaining(start, FLASH_TICKS) <= 0) hits.delete(id);
      fades = fades.filter(({ start, duration }) => remaining(start, duration) > 0);

      const areas: AreaView[] = fades.map(({ start, duration, ...area }) => ({
        ...area,
        opacity: 0.5 * remaining(start, duration),
      }));

      telegraphs = telegraphs.filter(
        ({ start, seconds }) => remaining(start, seconds * TICK_RATE) > 0,
      );
      for (const telegraph of telegraphs) {
        const { kind, follow, radius, start, seconds } = telegraph;
        // If the actor is gone, stay where it was last seen.
        const followed = shown.find(({ id }) => id === follow);
        if (followed) telegraph.position = followed.position;
        const area = { position: telegraph.position, facing: 0, radius, arc: Math.PI * 2 };
        areas.push(...warning(kind, area, 1 - remaining(start, seconds * TICK_RATE)));
      }

      const actors = shown.map((actor): ActorView => {
        const { id, kind, position, facing, health } = actor;
        const def = actorDef(content, kind);

        const progress = windupProgress(actor, content);
        if (actor.action && progress !== undefined) {
          const { range, arc } = skillDef(content, actor.action.skill).area;
          areas.push(...warning(kind, { position, facing, radius: range, arc }, progress));
        }

        const hitAt = hits.get(id);
        const flash = hitAt === undefined ? 0 : remaining(hitAt, FLASH_TICKS);
        return { id, kind, position, facing, health: health / def.maxHealth, flash };
      });
      return { focus, actors, areas };
    },
  };
}
