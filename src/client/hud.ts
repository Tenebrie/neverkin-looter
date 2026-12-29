import { TICK_RATE } from '../sim/config.ts';
import { getMaxHealth, getStamina, getTitle } from '../sim/actorStats.ts';
import type { Content } from '../sim/content.ts';
import { isInside } from '../sim/dungeon.ts';
import { findUsable, getPrompt } from '../sim/entities.ts';
import { findDropInReach } from '../sim/loot.ts';
import { nameRiftPlace } from '../sim/mood.ts';
import type { Rift, RiftDef } from '../sim/rift.ts';
import { getExperienceFactor, getHighestLevel, getLevel } from '../sim/levels.ts';
import { getOpenRift, getOpenRiftLevel, getSpecialDifficulty } from '../sim/rift.ts';
import type { Actor, World } from '../sim/world.ts';
import { INTERACT, RECALL } from './bindings.ts';
import { layerBar } from './barGhosts.ts';
import { getClaimedHealth, listModifiers } from './buffMeters.ts';
import { create } from './elements.ts';
import { getDropName } from './dropLabels.ts';

/** What the level of a rift does to the experience of someone in it, or undefined if it is as usual. */
export function describeGain(
    { levels }: Pick<Content, 'levels'>,
    rift: Pick<Rift, 'level'>,
    who: Pick<Actor, 'experience'>,
): string | undefined {
    if (!levels) return undefined;
    const level = getLevel({ levels }, who);
    const share = Math.round((getExperienceFactor(levels, rift.level ?? 1, level) - 1) * 100);
    if (share === 0 || level >= getHighestLevel(levels)) return undefined;
    if (share <= -100) return 'No experience at your level';
    return `${share > 0 ? '+' : '−'}${Math.abs(share)}% experience`;
}

/** Such as "Level 5 is open", or "Levels 5 to 7 are open" after skipping some. */
export const nameOpened = (from: number, to: number): string =>
    from === to ? `Level ${to} is open` : `Levels ${from} to ${to} are open`;

/** How close someone important must be for their health to show. */
const BOSS_DISTANCE = 18;
/** How long everyone is told that a rift is completed. The animation in index.html takes as long. */
const VICTORY_SECONDS = 8;

/** Such as 4:07. */
export const formatMinutes = (seconds: number): string =>
    `${Math.floor(seconds / 60)}:${`${Math.floor(seconds % 60)}`.padStart(2, '0')}`;

/** Such as "Rift level 4", or "Rift level 4, Hard", or "Training level 4". */
export const nameRift = (
    def: Pick<RiftDef, 'difficulties'>,
    rift: Pick<Rift, 'level' | 'difficulty' | 'training'>,
): string =>
    [
        `${rift.training ? 'Training' : 'Rift'} level ${rift.level ?? 1}`,
        getSpecialDifficulty(def, rift),
    ]
        .filter(Boolean)
        .join(', ');

/**
 * Whose health the boss bar shows: the closest living actor with a title, such as a boss or an
 * elite, near enough to the player.
 */
export function findBoss(
    content: Content,
    player: Actor,
    actors: readonly Actor[],
): Actor | undefined {
    let boss: Actor | undefined;
    let closest = BOSS_DISTANCE;
    for (const actor of actors) {
        const { x, y } = actor.position;
        const distance = Math.hypot(x - player.position.x, y - player.position.y);
        if (distance >= closest || actor.health <= 0) continue;
        if (getTitle(content, actor) === undefined) continue;
        [boss, closest] = [actor, distance];
    }
    return boss;
}

export interface Hud {
    /** Cheap to call every frame. */
    show(state: {
        player: Actor;
        /** Whose health the boss bar shows, see `findBoss`. */
        boss: Actor | undefined;
        /** As of the last snapshot. */
        world: Pick<
            World,
            'tick' | 'actors' | 'plainEntities' | 'drops' | 'rift' | 'completedRiftLevel'
        >;
        /** The ghost of their health bar, see `createBarGhosts`. */
        healthGhostOf: (id: number) => number | undefined;
        /** Whether the key for using things is for closing a shop or the locker now. */
        isBesideOpen: boolean;
    }): void;
    /** Shows a short message for a moment, such as why something can't be done. Also works without a player. */
    say(text: string, seconds?: number): void;
    /** Tells everyone that a kind of unique has been discovered, by its name. */
    announceDiscovery(name: string): void;
}

/** How long `say` shows a message. */
const MESSAGE_SECONDS = 1.6;
/** How long everyone who comes into a rift is told where it is. The animation in index.html takes as long. */
const ARRIVAL_SECONDS = 4;
/** How long a discovery is announced. The animation in index.html takes as long. */
const DISCOVERY_SECONDS = 4;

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
    const showRiftLevel = createLine('rift-level');
    const showGain = createLine('rift-gain');
    /** The highest open level as last seen, and what opened while this rift was. */
    let openLevel = Infinity;
    let opened: string | undefined;
    const showBoss = createLine('boss');
    const showVictory = createLine('victory');
    const victoryTime = document.createElement('div');
    victoryTime.className = 'time';
    document.getElementById('victory')?.append(victoryTime);
    const showArrival = createLine('arrival');
    /** The rift they are in, by when it opened, and since when. Undefined outside. */
    let arrival: { openedAt: number; at: number } | undefined;
    const showFallen = createLine('fallen');
    const showMessage = createLine('message');
    let forgetMessage: number | undefined;
    const showDiscovery = createLine('discovery');
    let discovery: { text: string; until: number } | undefined;
    const bar = document.createElement('div');
    bar.className = 'bar';
    const [change, fill, claim] = [create('', bar), create('fill', bar), create('claim', bar)];
    const stamina = document.createElement('div');
    stamina.className = 'stamina';
    const staminaFill = document.createElement('div');
    stamina.append(staminaFill);
    const modifiers = document.createElement('div');
    modifiers.className = 'modifiers';
    document.getElementById('boss')?.append(bar, stamina, modifiers);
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
        show({ player, boss, world, healthGhostOf, isBesideOpen }) {
            const { rift, tick } = world;
            const isAlive = player.health > 0;
            const drop = isAlive ? findDropInReach(world.drops, player, tick) : undefined;
            const usable = isAlive && !drop && findUsable(content, world, player);
            const pickUp = drop && `Pick up ${getDropName(content, drop)}`;
            const prompt =
                pickUp ?? (usable ? getPrompt(usable.def, getOpenRift(world)) : undefined);
            showPrompt(isBesideOpen ? undefined : prompt);
            const now = performance.now();
            if (discovery && now > discovery.until) discovery = undefined;
            showDiscovery(discovery?.text);

            const isInRift = rift !== null && isInside(rift.dungeon, player.position);
            showRiftLevel(
                isInRift && content.rift?.levels ? nameRift(content.rift, rift) : undefined,
            );
            if (!isInRift) arrival = undefined;
            else if (arrival?.openedAt !== rift.openedAt)
                arrival = { openedAt: rift.openedAt, at: now };
            const hasArrived = arrival !== undefined && now - arrival.at < ARRIVAL_SECONDS * 1000;
            showArrival(rift && hasArrived ? nameRiftPlace(content, rift) : undefined);
            showGain(isInRift && !rift.training ? describeGain(content, rift, player) : undefined);
            showHint(isInRift && isAlive ? 'Town portal' : undefined);
            showFallen(isAlive ? undefined : `You return to the ${isInRift ? 'entrance' : 'town'}`);
            const { openedAt = 0, completedAt } = rift ?? {};
            const nowOpen = getOpenRiftLevel(content, world);
            // Whoever joins hears of all that opened before, which is no news.
            if (nowOpen > openLevel && completedAt !== undefined)
                opened = nameOpened(openLevel + 1, nowOpen);
            if (!rift) opened = undefined;
            openLevel = nowOpen;
            const isVictory =
                completedAt !== undefined && tick - completedAt < VICTORY_SECONDS * TICK_RATE;
            const victory = content.rift?.getVictory?.(rift?.tileset) ?? 'Rift completed';
            showVictory(isVictory ? victory : undefined);
            if (isVictory) {
                const time = formatMinutes((completedAt - openedAt) / TICK_RATE);
                const next = opened === undefined ? '' : ` · ${opened}`;
                const line = `Rift completed in ${time}${next}`;
                if (victoryTime.textContent !== line) victoryTime.textContent = line;
            }
            showNotice(
                rift?.closesAt === undefined
                    ? undefined
                    : `The rift closes in ${Math.max(0, Math.ceil((rift.closesAt - tick) / TICK_RATE))}`,
            );

            showBoss(boss && getTitle(content, boss));
            if (boss) {
                const health = boss.health / getMaxHealth(content, boss);
                const line = listModifiers(content, boss).join(' · ');
                if (modifiers.textContent !== line) modifiers.textContent = line;
                const layers = layerBar(health, healthGhostOf(boss.id) ?? health);
                setStyle(fill, 'transform', `scaleX(${layers.solid.toFixed(4)})`);
                setStyle(change, 'transform', `scaleX(${layers.changing.toFixed(4)})`);
                const claimed = Math.min(layers.solid, getClaimedHealth(content, boss));
                setStyle(claim, 'transform', `scaleX(${claimed.toFixed(4)})`);
                const color = `#${layers.color.toString(16).padStart(6, '0')}`;
                setStyle(change, 'backgroundColor', color);
                const def = getStamina(content, boss);
                if (stamina.hidden !== !def) stamina.hidden = !def;
                if (def) {
                    const { amount, broken } = def;
                    const isBroken = broken in boss.buffs;
                    const part = isBroken ? 0 : (boss.stamina ?? amount) / amount;
                    setStyle(staminaFill, 'transform', `scaleX(${part.toFixed(3)})`);
                    const state = isBroken ? 'broken' : 'whole';
                    if (stamina.dataset.state !== state) stamina.dataset.state = state;
                }
            }
        },
        say(text, seconds = MESSAGE_SECONDS) {
            window.clearTimeout(forgetMessage);
            showMessage(text);
            forgetMessage = window.setTimeout(() => showMessage(undefined), seconds * 1000);
        },
        announceDiscovery(name) {
            const text = `Discovered: ${name}`;
            discovery = { text, until: performance.now() + DISCOVERY_SECONDS * 1000 };
            // From the start again, if another was being announced.
            const element = document.getElementById('discovery');
            if (element && !element.hidden) {
                element.hidden = true;
                void element.offsetWidth;
            }
        },
    };
}
