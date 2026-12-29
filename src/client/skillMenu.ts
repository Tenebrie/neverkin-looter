import type { Content, SkillCategory } from '../sim/content.ts';
import { getSkillDef, SKILL_CATEGORIES } from '../sim/content.ts';
import { getFormName } from '../sim/forms.ts';
import type { SkillName } from '../sim/names.ts';
import type { OpenSlot, SkillChoice } from '../sim/skillChoice.ts';
import {
    clearSlot,
    getSkillChoice,
    listChoosableSkills,
    OPEN_SLOTS,
    placeSkill,
} from '../sim/skillChoice.ts';
import { getVariation } from '../sim/skills.ts';
import type { Actor } from '../sim/world.ts';
import { SLOTS } from './bindings.ts';
import { create, createIcon, css, markAsAbout, markAsPanel, markAsValue } from './elements.ts';
import { getSkillTheme } from './skillTheme.ts';
import { isTyping } from './input.ts';
import { createSurfacePainter } from './paint/surfacePainter.ts';
import {
    appendDescription,
    describeSkillState,
    getLock,
    getSkillTurns,
    showSkill,
} from './skillTooltip.ts';
import { makePinnable } from './tooltipPin.ts';

const CATEGORY_NAMES: Readonly<Record<SkillCategory, string>> = {
    basic: 'Basic',
    secondary: 'Secondary',
    offense: 'Offense',
    support: 'Support',
    movement: 'Movement',
    utility: 'Utility',
};

/** How strongly the paint behind a skill in the list shows, from 0 to 1. */
const PAINT = { finished: '0.12', unfinished: '0.06' } as const;

/** The pointer has to go this far for a press to be a drag, in pixels. A click keeps the skill in hand. */
const DRAG_DISTANCE = 6;

/** A skill on its way somewhere. */
interface Held {
    skill: SkillName;
    /** The slot it was taken from. Dropped nowhere, it leaves that. */
    from?: OpenSlot;
    icon: HTMLElement;
    start: { x: number; y: number };
    /** Whether it was clicked rather than dragged, so that the next press puts it down. */
    isCarried: boolean;
}

/** What becomes of a choice when a skill is let go over a slot, or over none. */
export function dropSkill(
    choice: SkillChoice,
    { skill, from }: Pick<Held, 'skill' | 'from'>,
    slot: OpenSlot | undefined,
): SkillChoice {
    if (slot !== undefined) return placeSkill(choice, skill, slot);
    return from === undefined ? choice : clearSlot(choice, from);
}

interface SkillGroup {
    group: SkillCategory | 'unfinished';
    skills: SkillName[];
}

/**
 * The skills of each category, also of those without any, as that is worth knowing. The unfinished ones come last and in a
 * group of their own, if there are any, in the order of their categories.
 */
export function groupSkills(content: Content, skills: readonly SkillName[]): SkillGroup[] {
    const list = (category: SkillCategory, isUnfinished: boolean) =>
        skills.filter((skill) => {
            const def = getSkillDef(content, skill);
            return def.category === category && (def.isUnfinished ?? false) === isUnfinished;
        });
    const unfinished = SKILL_CATEGORIES.flatMap((category) => list(category, true));
    return [
        ...SKILL_CATEGORIES.map((group) => ({ group, skills: list(group, false) })),
        ...(unfinished.length > 0 ? [{ group: 'unfinished' as const, skills: unfinished }] : []),
    ];
}

const labelOf = (wanted: OpenSlot) => SLOTS.find(({ slot }) => slot === wanted)?.label ?? '';

/**
 * Where players choose which skill is in which slot: the slots above, and every skill of their class below.
 * Skills are dragged, or clicked and carried, from the list or between slots. `onToggle` hears of it opening
 * and closing, as the game waits meanwhile.
 */
export function createSkillMenu(host: HTMLElement, content: Content, onToggle: () => void) {
    const overlay = create('', host);
    overlay.id = 'skill-menu';
    overlay.hidden = true;
    const panel = create('panel', overlay);
    Object.assign(panel.dataset, { paint: '', quick: '', ui: '', calm: '' });
    markAsPanel(panel);
    const painter = createSurfacePainter(overlay);
    create('title', panel, 'Skills');
    const slotRow = create('slots', panel);
    const list = create('list', panel);
    list.dataset.scrolls = '';

    let held: Held | undefined;
    let player: Actor | undefined;
    /** What was arranged and not yet sent. Until then, it shows here already. */
    let arranged: SkillChoice | undefined;
    const getChoice = () => arranged ?? (player ? getSkillChoice(content, player) : {});

    /** The icon of a skill, with everything about it in its tooltip. */
    const createTile = (parent: HTMLElement, skill: SkillName, side: 'below' | 'right') => {
        const tile = create('tile', parent);
        const def = player && getSkillDef(content, getVariation(content, player, skill));
        if (def?.icon !== undefined) tile.append(createIcon(def.icon));
        const tooltip = create('tooltip', tile);
        tooltip.setAttribute('role', 'tooltip');
        tooltip.dataset.keywords = '';
        makePinnable(tile, tooltip);
        // Fixed, so that the list doesn't cut it off where it scrolls. It touches the icon, so that the
        // pointer never leaves both on its way there.
        tile.addEventListener('pointerenter', () => {
            const at = tile.getBoundingClientRect();
            const { offsetWidth: width, offsetHeight: height } = tooltip;
            const isRight = side === 'right';
            const left = isRight ? at.right : at.left + (at.width - width) / 2;
            const top = isRight ? at.top : at.bottom;
            Object.assign(tooltip.style, {
                left: `${Math.max(8, Math.min(window.innerWidth - width - 8, left))}px`,
                top: `${Math.max(8, Math.min(window.innerHeight - height - 8, top))}px`,
            });
        });
        return { tile, tooltip };
    };
    const colour = (element: HTMLElement, skill: SkillName) => {
        const def = player && getSkillDef(content, getVariation(content, player, skill));
        if (!player || !def) return;
        const { main, hot } = getSkillTheme(content, player, def);
        element.style.setProperty('--hue', css(main));
        element.style.setProperty('--main', css(main));
        element.style.setProperty('--hot', css(hot));
    };

    /** What is on the page for each skill, to keep its texts up to date. */
    interface Entry {
        skill: SkillName;
        tooltip: HTMLElement;
        row?: { texts: HTMLElement; key: HTMLElement };
    }
    let listed: Entry[] = [];
    let placed: Entry[] = [];

    const fillSlots = () => {
        const choice = getChoice();
        placed = [];
        slotRow.replaceChildren(
            ...OPEN_SLOTS.map((slot) => {
                const place = document.createElement('div');
                place.className = 'place';
                place.dataset.position = `${slot}`;
                place.dataset.spot = 'swipe';
                const skill = choice[slot];
                place.dataset.strength = skill === undefined ? '0' : '0.45';
                if (skill === undefined) create('tile', place);
                else {
                    markAsAbout(place, 'skill', skill);
                    colour(place, skill);
                    const { tooltip } = createTile(place, skill, 'below');
                    placed.push({ skill, tooltip });
                }
                markAsValue(create('key', place, labelOf(slot)));
                return place;
            }),
        );
        for (const { skill, row } of listed) {
            const slot = OPEN_SLOTS.find((other) => choice[other] === skill);
            if (row) row.key.textContent = slot === undefined ? '' : labelOf(slot);
        }
    };

    const fillList = (owner: Actor) => {
        list.replaceChildren();
        listed = [];
        const skills = listChoosableSkills(content, owner);
        // What a class lacks is still to come. What someone turned into just has less.
        const isThemselves = getFormName(content, owner) === undefined;
        for (const { group, skills: its } of groupSkills(content, skills)) {
            if (its.length === 0 && !isThemselves) continue;
            const isUnfinished = group === 'unfinished';
            create('section', list, isUnfinished ? 'Unfinished' : CATEGORY_NAMES[group]);
            create('line', list).dataset.spot = 'rule';
            const entries = create('entries', list);
            entries.toggleAttribute('data-unfinished', isUnfinished);
            if (its.length === 0) create('none', entries, 'None yet');
            for (const skill of its) {
                const entry = create('entry', entries);
                entry.dataset.spot = 'swipe';
                entry.dataset.strength = PAINT[isUnfinished ? 'unfinished' : 'finished'];
                markAsAbout(entry, 'skill', skill);
                colour(entry, skill);
                const { tooltip } = createTile(entry, skill, 'right');
                const texts = create('texts', entry);
                const key = create('key', entry);
                markAsValue(key);
                listed.push({ skill, tooltip, row: { texts, key } });
            }
        }
    };

    const fillTexts = (owner: Actor) => {
        for (const { skill, tooltip, row } of [...placed, ...listed]) {
            showSkill(tooltip, content, owner, skill);
            if (!row) continue;
            const variation = getVariation(content, owner, skill);
            const def = getSkillDef(content, variation);
            row.texts.replaceChildren();
            create('name', row.texts, def.name ?? variation);
            // The heading above says it for all others.
            const { category, isUnfinished = false } = getSkillDef(content, skill);
            if (isUnfinished && category) create('category', row.texts, CATEGORY_NAMES[category]);
            const lock = getLock(content, owner, skill);
            for (const text of lock) create('lock', row.texts, text);
            row.texts.parentElement?.toggleAttribute('data-locked', lock.length > 0);
            appendDescription(row.texts, content, def, getSkillTurns(content, owner, variation));
        }
    };

    const findPlace = ({ clientX, clientY }: MouseEvent): OpenSlot | undefined => {
        const under = document.elementFromPoint(clientX, clientY);
        // Those of the bar at the bottom take skills just as well.
        const position = under?.closest<HTMLElement>('#skill-menu .place, #skill-bar .slot')
            ?.dataset.position;
        return OPEN_SLOTS.find((slot) => `${slot}` === position);
    };
    const mark = (slot: OpenSlot | undefined) => {
        for (const place of slotRow.querySelectorAll<HTMLElement>('.place'))
            place.toggleAttribute(
                'data-held',
                slot !== undefined && place.dataset.position === `${slot}`,
            );
    };
    /** Whether a skill was in hand before the current press. */
    let wasHeld = false;
    const letGo = () => {
        held?.icon.remove();
        held = undefined;
        mark(undefined);
        delete overlay.dataset.dragging;
    };
    const drop = (event: MouseEvent) => {
        if (!held) return;
        const choice = getChoice();
        const next = dropSkill(choice, held, findPlace(event));
        letGo();
        if (JSON.stringify(next) !== JSON.stringify(choice)) arranged = next;
    };
    const follow = ({ clientX, clientY }: MouseEvent) => {
        if (!held) return;
        held.icon.style.transform = `translate(${clientX}px, ${clientY}px) translate(-50%, -50%)`;
    };
    const take = (event: PointerEvent, skill: SkillName, from?: OpenSlot) => {
        const icon = create('held-skill', overlay);
        colour(icon, skill);
        const def = player && getSkillDef(content, getVariation(content, player, skill));
        if (def?.icon !== undefined) icon.append(createIcon(def.icon));
        const start = { x: event.clientX, y: event.clientY };
        held = { skill, icon, start, isCarried: false, ...(from !== undefined && { from }) };
        overlay.dataset.dragging = '';
        follow(event);
    };

    // On the window and before the game, as skills are also let go beside the panel.
    const options = { capture: true };
    window.addEventListener(
        'pointerdown',
        (event) => {
            if (overlay.hidden || event.button !== 0) return;
            if (held) {
                drop(event);
                event.stopPropagation();
                return;
            }
            const { target } = event;
            if (!(target instanceof Element) || target.closest('.tooltip')) return;
            const source = target.closest<HTMLElement>('#skill-menu [data-skill]');
            const skill = source?.dataset.skill;
            if (skill !== undefined) take(event, skill, findPlace(event));
        },
        options,
    );
    window.addEventListener(
        'mousedown',
        (event) => {
            // The press that puts a skill down has done so by now, and is no attack.
            if (!overlay.hidden && event.button === 0 && wasHeld) event.stopPropagation();
        },
        options,
    );
    window.addEventListener('pointerup', (event) => {
        if (event.button !== 0) return;
        if (held && !held.isCarried) {
            const { x, y } = held.start;
            if (Math.hypot(event.clientX - x, event.clientY - y) > DRAG_DISTANCE) drop(event);
            else held.isCarried = true;
        }
        wasHeld = held !== undefined;
    });
    const cancel = () => {
        letGo();
        wasHeld = false;
    };
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('blur', cancel);
    window.addEventListener('pointermove', (event) => {
        if (!held) return;
        follow(event);
        mark(findPlace(event));
    });

    const setOpen = (isOpen: boolean) => {
        const isChange = overlay.hidden === isOpen;
        overlay.hidden = !isOpen;
        cancel();
        if (isChange) onToggle();
    };
    window.addEventListener(
        'keydown',
        (event) => {
            if (overlay.hidden || event.code !== 'Escape' || isTyping(event)) return;
            if (held) cancel();
            else setOpen(false);
            event.stopImmediatePropagation();
        },
        options,
    );

    let shownList = '';
    let shownSlots = '';
    let shownTexts = '';
    return {
        get isOpen() {
            return !overlay.hidden;
        },
        toggle: () => setOpen(overlay.hidden !== false),
        close: () => setOpen(false),
        /** What the player has arranged since the last call, for the next tick. */
        takeChoice(): SkillChoice | undefined {
            const choice = arranged;
            arranged = undefined;
            return choice;
        },
        /** Cheap to call every frame. */
        show(owner: Actor): void {
            player = owner;
            if (overlay.hidden) return;
            // Another weapon can bring another variation, with an icon and colours of its own.
            const variations = listChoosableSkills(content, owner).map((skill) =>
                getVariation(content, owner, skill),
            );
            const listState = JSON.stringify([owner.kind, variations]);
            const slotState = JSON.stringify([listState, getChoice()]);
            const textState = JSON.stringify([slotState, describeSkillState(content, owner)]);
            if (listState !== shownList) fillList(owner);
            if (slotState !== shownSlots) fillSlots();
            if (textState !== shownTexts) fillTexts(owner);
            [shownList, shownSlots, shownTexts] = [listState, slotState, textState];
        },
        /** Call every frame, also while the game is paused. */
        paint(time: number): void {
            if (!overlay.hidden) painter.paint(time);
        },
    };
}
