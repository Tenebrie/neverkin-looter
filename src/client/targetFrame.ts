import { getMaxHealth, getSize, getTitle } from '../sim/actorStats.ts';
import type { Content } from '../sim/content.ts';
import { getActorDef, getBuffDef } from '../sim/content.ts';
import { getArmor } from '../sim/defences.ts';
import type { DamageType } from '../sim/stats.ts';
import { DAMAGE_TYPES, getMainType, getSkillMix, getStats, resistanceOf } from '../sim/stats.ts';
import type { Actor, Vec2 } from '../sim/world.ts';
import type { ScreenRect } from './render/renderer.ts';
import { getBuffMeter } from './buffMeters.ts';
import { create, css } from './elements.ts';
import { appendKeywordText, getKeywords } from './keywords.ts';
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
    const { team } = getActorDef(content, player.kind);
    return actor.health > 0 && getActorDef(content, actor.kind).team !== team;
}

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
    if (drawn) {
        const { left, top, right, bottom } = drawn;
        return {
            left: left - SLACK,
            top: top - SLACK,
            right: right + SLACK,
            bottom: bottom + SLACK,
            middle: { x: (left + right) / 2, y: (top + bottom) / 2 },
        };
    }
    const def = getActorDef(content, actor.kind);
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

/** Who the pointer is on, if anyone: the closest opponent whose body it touches on screen. */
export function findPointedAt(
    content: Content,
    player: Actor,
    actors: readonly Actor[],
    pointer: Vec2,
    toScreen: (ground: Vec2, height: number) => Vec2,
    getBounds?: GetScreenBounds,
): Actor | undefined {
    let found: Actor | undefined;
    let closest = Infinity;
    for (const actor of actors) {
        if (!isPickable(content, player, actor)) continue;
        const area = getPickArea(content, actor, toScreen, getBounds);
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
    const skills = [...getActorDef(content, actor.kind).skills];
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

/**
 * At the top of the screen: the monster under the pointer, with its health, what it deals and what
 * protects it, so that players can tell what to wear and what to expect.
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
    const deals = create('deals', frame);
    const guards = create('guards', frame);
    let shown = '';

    const describe = (actor: Actor) => {
        const def = getActorDef(content, actor.kind);
        const stats = getStats(content, actor);
        const types = getDealtTypes(content, actor);
        const armor = Math.round(getArmor(content, actor));
        const resists = DAMAGE_TYPES.flatMap((type) => {
            const value = stats[resistanceOf(type)];
            return value === 0 ? [] : [{ type, text: `${getTypeName(content, type)} ${value}%` }];
        });
        // Those that stay are what makes it special.
        const modifiers = Object.keys(actor.buffs)
            .map((buff) => getBuffDef(content, buff))
            .filter(({ seconds }) => seconds === undefined)
            .flatMap(({ name: modifier }) => modifier ?? []);
        const title = getTitle(content, actor) ?? actor.label ?? def.name ?? actor.kind;
        return { title, types, armor, resists, modifiers };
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
                    about.armor <= 0 &&
                    about.resists.length === 0);
            if (frame.hidden !== isEmpty) frame.hidden = isEmpty;
            setFlag(frame, 'locked', isLockedOn);
            setFlag(frame, 'boss', isBoss);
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
            const { title, types, armor, resists, modifiers } = about;
            const key = JSON.stringify([target.id, title, types, armor, resists, modifiers]);
            if (key === shown) return;
            shown = key;
            name.replaceChildren(title);
            if (modifiers.length > 0)
                appendKeywordText(create('modifiers', name), modifiers.join(' · '), keywords);
            deals.replaceChildren();
            if (types.length > 0) create('label', deals, 'Deals');
            for (const type of types) {
                const element = create('type', deals);
                element.style.color = colorOf(type);
                appendKeywordText(element, getTypeName(content, type), keywords);
            }
            guards.replaceChildren();
            if (armor > 0 || resists.length > 0)
                appendKeywordText(create('label', guards), '[[Resists|Resistance]]', keywords);
            if (armor > 0) appendKeywordText(create('type', guards), `Armor ${armor}`, keywords);
            for (const { type, text } of resists) {
                const element = create('type', guards);
                element.style.color = colorOf(type);
                appendKeywordText(element, text, keywords);
            }
            guards.hidden = armor <= 0 && resists.length === 0;
        },
    };
}
