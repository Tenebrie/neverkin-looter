import { getMaxHealth, getName, getSize, getTitle } from '../sim/actorStats.ts';
import { isLocked } from '../sim/buffs.ts';
import type { Content } from '../sim/content.ts';
import { getActorDef, getBuffDef } from '../sim/content.ts';
import { getArmor } from '../sim/defences.ts';
import type { DamageType } from '../sim/stats.ts';
import {
    canHeal,
    DAMAGE_TYPES,
    getDamageMix,
    getMainHealing,
    getMainType,
    getSkillMix,
    getStats,
    HARMFUL_TYPES,
    resistanceOf,
    WEAPON_TYPES,
} from '../sim/stats.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import type { ScreenRect } from './render/renderer.ts';
import { getBuffMeter } from './buffMeters.ts';
import type { TilePlace } from './statusTiles.ts';
import { createTileColumns, describeStacks, placeTile } from './statusTiles.ts';
import { create, css } from './elements.ts';
import { appendKeywordText, createKeywordTile, getKeyword, getKeywords } from './keywords.ts';
import { showLockBadge } from './lockBadge.ts';
import { getTypeName } from './statText.ts';

/** How far from a body the pointer may be and still be on it, in pixels. */
const SLACK = 10;

/**
 * Where the pointer is on an actor's body on screen, in pixels: a rectangle around it, a little
 * larger all around. `middle` is how close to it the pointer is, when it is on several.
 */
export interface PickArea extends ScreenRect {
    middle: Vec2;
}

/** Where a renderer drew an actor's body on screen, see `Renderer.getScreenBounds`. */
export type GetScreenBounds = (actorId: number) => ScreenRect | undefined;

/** Whether the pointer can be on this actor at all: an opponent of the player, alive. */
export function isPickable(content: Content, player: Actor, actor: Actor): boolean {
    const { team } = getActorDef(content, player);
    return actor.health > 0 && getActorDef(content, actor).team !== team;
}

/** Whether the player can aim at this actor to heal them: an ally, alive, and never the player. */
export function isHealable(content: Content, player: Actor, actor: Actor): boolean {
    const { team } = getActorDef(content, player);
    if (actor.id === player.id || actor.health <= 0) return false;
    return getActorDef(content, actor).team === team && canHeal(content, player);
}

/** The colour of what the player heals with, for whoever they aim at with it. */
export const getHealingColor = (content: Content, player: Actor): number =>
    content.damageTypes?.[getMainHealing(getDamageMix(content, player))]?.theme.main ?? 0xffffff;

/** What was drawn, and a little around it. */
export const growBounds = ({ left, top, right, bottom }: ScreenRect, slack = SLACK): PickArea => ({
    left: left - slack,
    top: top - slack,
    right: right + slack,
    bottom: bottom + slack,
    middle: { x: (left + right) / 2, y: (top + bottom) / 2 },
});

/**
 * An actor's `PickArea`, which `findPointedAt` uses, and so does the overlay that shows them. Around
 * its body as the renderer drew it, or without that, from its feet to its head and as wide as its
 * body there.
 */
export function getPickArea(
    content: Content,
    actor: Actor,
    toScreen: (ground: Vec2, height: number) => Vec2,
    getBounds?: GetScreenBounds,
): PickArea {
    const drawn = getBounds?.(actor.id);
    if (drawn) return growBounds(drawn);
    const def = getActorDef(content, actor);
    const height = (def.model?.height ?? 1) * getSize(content, actor);
    const foot = toScreen(actor.position, 0);
    const head = toScreen(actor.position, height);
    const tall = Math.max(1, foot.y - head.y);
    const wide = (tall * def.radius * getSize(content, actor)) / height + SLACK;
    return {
        left: foot.x - wide,
        top: head.y - SLACK,
        right: foot.x + wide,
        bottom: foot.y + SLACK,
        middle: { x: foot.x, y: (foot.y + head.y) / 2 },
    };
}

/** The areas of all opponents, or of others, which is what clicks and the debug view go by. */
export const listPickAreas = (
    content: Content,
    player: Actor,
    actors: readonly Actor[],
    toScreen: (ground: Vec2, height: number) => Vec2,
    getBounds?: GetScreenBounds,
    isMeant = isPickable,
): { actor: Actor; area: PickArea }[] =>
    actors
        .filter((actor) => isMeant(content, player, actor))
        .map((actor) => ({ actor, area: getPickArea(content, actor, toScreen, getBounds) }));

/** Who the pointer is on, if anyone: the closest of these whose body it touches on screen. */
export function findPointedAt(
    content: Content,
    player: Actor,
    actors: readonly Actor[],
    pointer: Vec2,
    toScreen: (ground: Vec2, height: number) => Vec2,
    getBounds?: GetScreenBounds,
    isMeant = isPickable,
): Actor | undefined {
    let found: Actor | undefined;
    let closest = Infinity;
    const areas = listPickAreas(content, player, actors, toScreen, getBounds, isMeant);
    for (const { actor, area } of areas) {
        const { left, top, right, bottom, middle } = area;
        if (pointer.x < left || pointer.x > right || pointer.y < top || pointer.y > bottom)
            continue;
        const distance = Math.hypot(pointer.x - middle.x, pointer.y - middle.y);
        if (distance < closest) [found, closest] = [actor, distance];
    }
    return found;
}

/** Sets or removes a `data-` attribute, touching the page only when it changes. */
function setFlag(element: HTMLElement, name: string, isOn: boolean): void {
    if ((element.dataset[name] !== undefined) === isOn) return;
    if (isOn) element.dataset[name] = '';
    else delete element.dataset[name];
}

/** What a monster deals: the main type of each of its skills, also those its modifiers give it. */
export function getDealtTypes(content: Content, actor: Actor): DamageType[] {
    const skills = [...getActorDef(content, actor).skills];
    for (const name of Object.keys(actor.buffs)) {
        const { casts, castsOnDeath } = getBuffDef(content, name);
        if (casts) skills.push(casts.skill);
        if (castsOnDeath !== undefined) skills.push(castsOnDeath);
    }
    // Skills that don't hurt, such as shielding friends, have no say.
    const hurting = skills.filter((skill) => {
        const def = content.skills[skill];
        return def?.damageType !== undefined || Object.keys(def?.values ?? {}).includes('damage');
    });
    const types = hurting.map((skill) => getMainType(getSkillMix(content, actor, skill)));
    return DAMAGE_TYPES.filter((type) => types.includes(type));
}

/** Types that weapons deal anyway, as players expect. */
const NAMELESS_TYPES: ReadonlySet<DamageType> = new Set(WEAPON_TYPES);

/** The armor that fills its icon. Each third has a name of its own, and today's brutes are in the last. */
const FULL_ARMOR = 15;

/** How heavy armor is, in words and as a part of 1, as players don't need to know the number. */
export function describeArmor(armor: number): { text: string; part: number } {
    const part = Math.min(1, armor / FULL_ARMOR);
    const text = part < 1 / 3 ? 'Lightly Armored' : part < 2 / 3 ? 'Armored' : 'Heavily Armored';
    return { text, part };
}

/** A resistance in its explanation. A weakness also says what it does. */
export const describeResistance = (value: number): string =>
    value < 0
        ? `[[Resistance]] \u2212${-value}%: takes ${-value}% more of it`
        : `[[Resistance]] ${value}%`;

/** An icon in the frame that fills up, for what protects a monster, or for what it is weak to. */
interface Guard {
    /** The keyword that explains it. */
    name: string;
    detail: string;
    /** From 0 to 1. */
    part: number;
    isWeak: boolean;
}

/**
 * At the top of the screen: the monster, or the ally to heal, under the pointer, with its health, the
 * types it deals and, as icons, what protects it, so that players can tell what to wear and what to
 * expect.
 */
export function createTargetFrame(host: HTMLElement, content: Content) {
    const frame = create('hud', host);
    frame.id = 'target';
    frame.hidden = true;
    // Only its keywords take the pointer, and only while locked on. Clicking one says what it means.
    frame.dataset.ui = '';
    frame.dataset.keywords = '';
    const keywords = getKeywords(content);
    const name = create('name', frame);
    const bar = create('bar', frame);
    const fill = create('fill', bar);
    // Also for the boss, under the boss bar.
    const meter = create('meter', frame);
    const meterFill = create('fill', meter);
    const alignment = create('alignment', frame);
    const row = create('guards', frame);
    /** What it has for a while, such as Frozen or Pinned. */
    const passing = create('guards passing', frame);
    const passingTiles = new Map<string, HTMLElement>();
    let columns = createTileColumns(content);
    /** Whose columns those are. */
    let columnsOf: number | undefined;
    /** By the keyword, and kept while it changes, so that an explanation under the pointer stays. */
    const tiles = new Map<string, HTMLElement>();
    let shown = '';

    const describe = (actor: Actor) => {
        if (columnsOf !== actor.id) {
            columnsOf = actor.id;
            columns = createTileColumns(content);
        }
        const def = getActorDef(content, actor);
        const stats = getStats(content, actor);
        // What weapons deal is what players expect.
        const isFriend = def.team === 'players';
        const types = isFriend
            ? []
            : getDealtTypes(content, actor).filter((type) => !NAMELESS_TYPES.has(type));
        const armor = Math.round(getArmor(content, actor));
        const guards: Guard[] = [];
        if (armor > 0) {
            const { text, part } = describeArmor(armor);
            guards.push({ name: 'Armor', detail: text, part, isWeak: false });
        }
        for (const type of HARMFUL_TYPES) {
            const value = Math.round(stats[resistanceOf(type)]);
            if (value === 0) continue;
            guards.push({
                name: getTypeName(content, type),
                detail: describeResistance(value),
                part: Math.min(1, Math.abs(value) / 100),
                isWeak: value < 0,
            });
        }
        // Those that stay are what makes it special.
        const modifiers = Object.keys(actor.buffs)
            .map((buff) => getBuffDef(content, buff))
            .filter(({ seconds, breaksOutOf }) => seconds === undefined && !breaksOutOf)
            .flatMap(({ name: modifier }) => modifier ?? []);
        // A buildup may stay once it is there, and what it leads to counts as passing too.
        const passingBuffs = Object.keys(actor.buffs).filter((buff) => {
            const { seconds, name: called, icon, breaksOutOf } = getBuffDef(content, buff);
            const passes = seconds !== undefined || breaksOutOf !== undefined;
            return passes && called !== undefined && icon !== undefined;
        });
        const places = columns.place(passingBuffs, performance.now() / 1000);
        const conditions = passingBuffs.flatMap((buff) => {
            const def = getBuffDef(content, buff);
            const { name: called, maxStacks = 1 } = def;
            const place = places.get(buff);
            const stacks = actor.buffs[buff]?.stacks ?? 0;
            const filled = def.tile === 'meter' ? stacks / maxStacks : undefined;
            const isWaiting = isLocked(content, actor, buff);
            const count = describeStacks(content, buff, stacks);
            return called !== undefined && place
                ? [{ name: called, count, filled, isWaiting, place }]
                : [];
        });
        const title = isFriend
            ? getName(content, actor)
            : (getTitle(content, actor) ?? actor.label ?? def.name ?? actor.kind);
        return { title, isFriend, types, guards, modifiers, conditions };
    };

    const drawGuards = (guards: readonly Guard[]) => {
        for (const [name, tile] of tiles) {
            if (guards.some((guard) => guard.name === name)) continue;
            tile.remove();
            tiles.delete(name);
        }
        guards.forEach(({ name: guarded, detail, part, isWeak }, index) => {
            let tile = tiles.get(guarded);
            if (!tile) {
                const keyword = getKeyword(keywords, guarded);
                if (!keyword) return;
                tile = createKeywordTile(keyword);
                tile.classList.add('guard');
                tiles.set(guarded, tile);
            }
            tile.dataset.detail = detail;
            tile.dataset.kind = isWeak ? 'weakness' : 'resistance';
            tile.style.setProperty('--part', `${(part * 100).toFixed(1)}%`);
            // In their order, also when one comes back. Moving one would take the pointer off it.
            if (row.children[index] !== tile) row.insertBefore(tile, row.children[index] ?? null);
        });
        row.hidden = tiles.size === 0;
    };

    interface Condition {
        name: string;
        /** The number on it, if it has one. */
        count: string;
        /** From 0 to 1, if it is something that fills up. */
        filled: number | undefined;
        /** It neither grows nor fades, as what it leads to lasts. */
        isWaiting: boolean;
        place: TilePlace;
    }
    const drawConditions = (conditions: readonly Condition[]) => {
        for (const [name, tile] of passingTiles) {
            if (conditions.some((one) => one.name === name)) continue;
            tile.remove();
            passingTiles.delete(name);
        }
        for (const { name, count, filled, isWaiting, place } of conditions) {
            let tile = passingTiles.get(name);
            if (!tile) {
                const keyword = getKeyword(keywords, name);
                if (!keyword) continue;
                tile = createKeywordTile(keyword);
                tile.classList.add('guard');
                tile.dataset.kind = 'condition';
                create('stacks', tile);
                passing.append(tile);
                passingTiles.set(name, tile);
            }
            tile.style.setProperty('--part', `${((filled ?? 0) * 100).toFixed(1)}%`);
            showLockBadge(tile, isWaiting);
            placeTile(tile, place);
            const number = tile.querySelector('.stacks');
            if (number && number.textContent !== count) number.textContent = count;
        }
        passing.hidden = passingTiles.size === 0;
    };

    const colorOf = (type: DamageType) => css(content.damageTypes?.[type].theme.main ?? 0xffffff);

    return {
        /**
         * Cheap to call every frame. Its keywords can be clicked only while `isLockedOn`, so that
         * otherwise clicks go through to monsters under it. For the boss, whose name and health are
         * already in the boss bar, it shows only the rest, under that bar.
         */
        show(target: Actor | undefined, isLockedOn = false, isBoss = false): void {
            const about = target && describe(target);
            const filling = target && getBuffMeter(content, target);
            const isEmpty =
                !about ||
                (isBoss &&
                    !filling &&
                    about.types.length === 0 &&
                    about.guards.length === 0 &&
                    about.conditions.length === 0);
            if (frame.hidden !== isEmpty) frame.hidden = isEmpty;
            setFlag(frame, 'locked', isLockedOn);
            setFlag(frame, 'boss', isBoss);
            setFlag(frame, 'friend', about?.isFriend === true);
            if (!target || !about) {
                shown = '';
                return;
            }
            const part = Math.max(0, target.health / getMaxHealth(content, target));
            const width = `${(part * 100).toFixed(1)}%`;
            if (fill.style.width !== width) fill.style.width = width;
            if (meter.hidden !== !filling) meter.hidden = !filling;
            if (filling) {
                const part = `${(filling.value * 100).toFixed(1)}%`;
                if (meterFill.style.width !== part) meterFill.style.width = part;
                const color = css(filling.color);
                if (meter.style.getPropertyValue('--main') !== color)
                    meter.style.setProperty('--main', color);
            }
            const { title, types, guards, modifiers, conditions } = about;
            const key = JSON.stringify([target.id, title, types, guards, modifiers, conditions]);
            if (key === shown) return;
            shown = key;
            name.replaceChildren(title);
            if (modifiers.length > 0)
                appendKeywordText(create('modifiers', name), modifiers.join(' · '), keywords);
            alignment.replaceChildren();
            for (const type of types) {
                const element = create('type', alignment);
                element.style.color = colorOf(type);
                const typeName = getTypeName(content, type);
                appendKeywordText(element, `[[${typeName} Aligned|${typeName}]]`, keywords);
            }
            alignment.hidden = types.length === 0;
            drawGuards(guards);
            drawConditions(conditions);
        },
    };
}
