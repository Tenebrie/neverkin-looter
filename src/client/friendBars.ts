import { getMaxHealth, getName } from '../sim/actorStats.ts';
import type { Content } from '../sim/content.ts';
import { getActorDef, isPlayer } from '../sim/content.ts';
import { isInside } from '../sim/dungeon.ts';
import { getLevel } from '../sim/levels.ts';
import type { Rift } from '../sim/rift.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import { create, createIcon, css } from './elements.ts';

/** Points to the right. */
const ARROW = 'M4 4 L21 12 L4 20 L8.5 12 Z';

export interface FriendState {
    id: number;
    name: string;
    /** Missing where nobody has levels. */
    level?: number;
    color: number;
    /** From 0 (dead) to 1. */
    health: number;
    /** Where they are, if it isn't the same place as ours, or that they need a moment. */
    note: string;
    /** The way to them, in radians, if they are out of sight. 0 is to the right. */
    direction: number | undefined;
}

/** How the other players are doing, and where to find them. */
export function describeFriends(
    content: Content,
    player: Actor,
    actors: readonly Actor[],
    rift: Rift | null,
    isInSight: (position: Vec2) => boolean,
): FriendState[] {
    const isInRift = ({ position }: Actor) => rift !== null && isInside(rift.dungeon, position);
    return actors
        .filter((actor) => actor.id !== player.id && isPlayer(content, actor))
        .sort((a, b) => a.id - b.id)
        .map((friend) => {
            const { id, position } = friend;
            const { model } = getActorDef(content, friend);
            const health = Math.max(0, friend.health) / getMaxHealth(content, friend);
            const isTogether = isInRift(friend) === isInRift(player);
            const inside = rift?.training ? 'In training' : 'In the rift';
            const place = isInRift(friend) ? inside : 'In the town';
            return {
                id,
                name: getName(content, friend),
                ...(content.levels && { level: getLevel(content, friend) }),
                color: model?.color ?? 0xffffff,
                health,
                note: health === 0 ? 'Fallen' : isTogether ? '' : place,
                direction:
                    isTogether && !isInSight(position)
                        ? Math.atan2(position.y - player.position.y, position.x - player.position.x)
                        : undefined,
            };
        });
}

/** Shows them in a corner. Touches the page only for what changed. */
export function createFriendBars(host: HTMLElement) {
    const list = create('', host);
    list.id = 'friends';
    const createEntry = () => {
        const entry = create('friend', list);
        const name = create('name', entry);
        const level = create('level', entry);
        const note = create('note', entry);
        const fill = create('', create('bar', entry));
        const arrow = createIcon(ARROW);
        entry.append(arrow);
        return { entry, name, level, note, fill, arrow, shown: '' };
    };
    const entries = new Map<number, ReturnType<typeof createEntry>>();

    return {
        /** Cheap to call every frame. */
        show(friends: readonly FriendState[]): void {
            const gone = new Set(entries.keys());
            for (const { id, name, level, color, health, note, direction } of friends) {
                gone.delete(id);
                const parts = entries.get(id) ?? createEntry();
                entries.set(id, parts);
                const degrees =
                    direction === undefined ? '' : `${Math.round((direction * 180) / Math.PI)}`;
                const state = [name, level, color, health.toFixed(3), note, degrees].join('|');
                if (parts.shown === state) continue;
                parts.shown = state;
                parts.entry.style.setProperty('--main', css(color));
                parts.entry.dataset.state = health === 0 ? 'fallen' : 'alive';
                parts.name.textContent = name;
                parts.level.textContent = level === undefined ? '' : `Level ${level}`;
                parts.note.textContent = note;
                parts.fill.style.transform = `scaleX(${health.toFixed(3)})`;
                parts.arrow.style.visibility = degrees === '' ? 'hidden' : 'visible';
                if (degrees !== '') parts.arrow.style.transform = `rotate(${degrees}deg)`;
            }
            for (const id of gone) {
                entries.get(id)?.entry.remove();
                entries.delete(id);
            }
        },
    };
}
