import { toTicks } from '../sim/config.ts';
import type { Content } from '../sim/content.ts';
import { actorDef, skillDef } from '../sim/content.ts';
import type { SimEvent } from '../sim/events.ts';
import { windupProgress } from '../sim/skills.ts';
import type { Vec2, World } from '../sim/world.ts';
import type { ActorView, AreaView, Look, View } from './render/renderer.ts';

const FLASH_TICKS = toTicks(0.12);
const SWING_TICKS = toTicks(0.15);
const DEATH_TICKS = toTicks(0.3);
const WARNING_COLOR = 0xff3020;

/** An area that fades out. */
type Fade = Omit<AreaView, 'opacity'> & { start: number; duration: number };

/** Decides what to show, for any renderer. Times are in ticks, and may be between two ticks. */
export function createScene(content: Content, looks: Readonly<Record<string, Look>>) {
  const hits = new Map<number, number>();
  let fades: Fade[] = [];
  const colorOf = (kind: string) => looks[kind]?.color ?? 0xffffff;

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
        } else {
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

    view(world: World, moved: readonly ActorView[], focus: Vec2, time: number): View {
      const remaining = (start: number, duration: number) =>
        Math.min(1, 1 - (time - start) / duration);

      for (const [id, start] of hits) if (remaining(start, FLASH_TICKS) <= 0) hits.delete(id);
      fades = fades.filter(({ start, duration }) => remaining(start, duration) > 0);

      const areas: AreaView[] = fades.map(({ start, duration, ...area }) => ({
        ...area,
        opacity: 0.5 * remaining(start, duration),
      }));

      const current = new Map(world.actors.map((actor) => [actor.id, actor]));
      const actors = moved.map((view) => {
        const actor = current.get(view.id);
        if (!actor) return view;
        const def = actorDef(content, actor.kind);

        const progress = windupProgress(actor, content);
        if (def.team === 'monsters' && actor.action && progress !== undefined) {
          const { range, arc } = skillDef(content, actor.action.skill).area;
          const { position, facing } = view;
          const warning = { position, facing, arc, color: WARNING_COLOR };
          areas.push(
            { ...warning, radius: range, opacity: 0.2 },
            { ...warning, radius: range * progress, opacity: 0.35 },
          );
        }

        const hitAt = hits.get(view.id);
        return {
          ...view,
          health: actor.health / def.maxHealth,
          flash: hitAt === undefined ? 0 : remaining(hitAt, FLASH_TICKS),
        };
      });
      return { focus, actors, areas };
    },
  };
}
