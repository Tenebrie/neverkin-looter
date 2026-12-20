import { TICK_RATE } from '../sim/config.ts';
import type { Content } from '../sim/content.ts';
import { getActorDef } from '../sim/content.ts';
import { isInside } from '../sim/dungeon.ts';
import { findObjectInReach } from '../sim/objects.ts';
import type { Rift } from '../sim/rift.ts';
import type { Actor } from '../sim/world.ts';
import { INTERACT, RECALL } from './bindings.ts';
import { layerHealth } from './healthTrails.ts';

/** How close someone important must be for their health to show. */
const BOSS_DISTANCE = 18;

export interface Hud {
    /** Cheap to call every frame. */
    show(state: {
        player: Actor;
        actors: readonly Actor[];
        rift: Rift | null;
        /** The game's time, as of the last snapshot. */
        tick: number;
        /** See `createHealthTrails`. */
        healthTrailOf: (id: number) => number | undefined;
    }): void;
}

/** Text on top of the game: what can be done here, and what is about to happen. */
export function createHud(host: HTMLElement, content: Content): Hud {
    const add = (id: string) => {
        const element = document.createElement('div');
        element.id = id;
        element.className = 'hud';
        element.hidden = true;
        host.append(element);
        return element;
    };
    /** Shows a text, after the key that does it. Touches the page only if something changed. */
    const createLine = (id: string, key?: string) => {
        const element = add(id);
        const text = document.createElement('span');
        if (key !== undefined) {
            const cap = document.createElement('kbd');
            cap.textContent = key;
            element.append(cap);
        }
        element.append(text);
        return (value: string | undefined) => {
            if (element.hidden !== (value === undefined)) element.hidden = value === undefined;
            if (value !== undefined && text.textContent !== value) text.textContent = value;
        };
    };
    const showPrompt = createLine('prompt', INTERACT.label);
    const showHint = createLine('hint', RECALL.label);
    const showNotice = createLine('notice');
    const showBoss = createLine('boss');
    const bar = document.createElement('div');
    bar.className = 'bar';
    const [change, fill] = [document.createElement('div'), document.createElement('div')];
    bar.append(change, fill);
    const stamina = document.createElement('div');
    stamina.className = 'stamina';
    const staminaFill = document.createElement('div');
    stamina.append(staminaFill);
    document.getElementById('boss')?.append(bar, stamina);
    const setStyle = (
        element: HTMLElement,
        name: 'transform' | 'backgroundColor',
        value: string,
    ) => {
        if (element.dataset[name] === value) return;
        element.dataset[name] = value;
        element.style[name] = value;
    };

    return {
        show({ player, actors, rift, tick, healthTrailOf }) {
            const isAlive = player.health > 0;
            const object =
                isAlive &&
                findObjectInReach(
                    content,
                    rift,
                    player.position,
                    ({ prompt }) => prompt !== undefined,
                );
            showPrompt(object ? object.def.prompt?.(rift) : undefined);

            const isInRift = rift !== null && isInside(rift.dungeon, player.position);
            showHint(isInRift && isAlive ? 'Return to town (stand still)' : undefined);
            showNotice(
                rift?.closesAt === undefined
                    ? undefined
                    : `The rift closes in ${Math.max(0, Math.ceil((rift.closesAt - tick) / TICK_RATE))}`,
            );

            const boss = actors.find(({ kind, health, position }) => {
                if (getActorDef(content, kind).title === undefined || health <= 0) return false;
                const { x, y } = player.position;
                return Math.hypot(position.x - x, position.y - y) < BOSS_DISTANCE;
            });
            const def = boss && getActorDef(content, boss.kind);
            showBoss(def?.title);
            if (boss && def) {
                const health = boss.health / def.maxHealth;
                const layers = layerHealth(health, healthTrailOf(boss.id) ?? health);
                setStyle(fill, 'transform', `scaleX(${layers.solid.toFixed(4)})`);
                setStyle(change, 'transform', `scaleX(${layers.changing.toFixed(4)})`);
                const color = `#${layers.color.toString(16).padStart(6, '0')}`;
                setStyle(change, 'backgroundColor', color);
                if (stamina.hidden !== !def.stamina) stamina.hidden = !def.stamina;
                if (def.stamina) {
                    const { amount, broken } = def.stamina;
                    const isBroken = broken in boss.buffs;
                    const part = isBroken ? 0 : (boss.stamina ?? amount) / amount;
                    setStyle(staminaFill, 'transform', `scaleX(${part.toFixed(3)})`);
                    const state = isBroken ? 'broken' : 'whole';
                    if (stamina.dataset.state !== state) stamina.dataset.state = state;
                }
            }
        },
    };
}
