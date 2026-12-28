import { findAffixDef, getItemName, openFor } from '../sim/affixes.ts';
import type { ActorKind } from '../sim/names.ts';
import type { Content } from '../sim/content.ts';
import type { CraftAction, CraftOutcome } from '../sim/crafting.ts';
import { canCraft, listOutcomes } from '../sim/crafting.ts';
import type { Inventory } from '../sim/inventory.ts';
import { getWornItems } from '../sim/inventory.ts';
import type { Item, RolledAffix } from '../sim/items.ts';
import { getItemDef } from '../sim/items.ts';
import { getCount } from '../sim/stacks.ts';
import type { Vec2 } from '../sim/world.ts';
import { create, markAsPanel } from './elements.ts';
import { createItemIcon } from './itemIcon.ts';
import { appendKeywordText, getKeywords } from './keywords.ts';
import { describeRange } from './rolledRange.ts';
import { sortAffixes } from './statOrder.ts';
import { describeAffix } from './statText.ts';

// Using a memento: it is at the pointer until an item is clicked. Some work on the item right away. For
// others, a list of the item's affixes says what would come of using it on each. Both go on until the
// memento is put away, as one rarely winds only once.

/** From the pointer to the list, and from there to the edges of the window, in pixels. */
const OFFSET = 14;
const MARGIN = 8;
/** What is used, next to the pointer, in pixels. */
const CURSOR_SIZE = 44;
/** Less than anyone needs to see what came of a turn, and more than a double click takes, in milliseconds. */
const REACTION_MS = 200;
/** The server has answered by then, or never will, in milliseconds. */
const ANSWER_MS = 3000;
/** How long what the last one did can still be read, if the pointer stays there, in milliseconds. */
const RESULT_MS = 4000;
/** With more than this, a list of all that could come of it would fill the window. */
const MOST_LISTED = 12;

export function createCraftPicker(
    host: HTMLElement,
    content: Content,
    act: (action: CraftAction) => void,
) {
    const cursor = create('', host);
    cursor.id = 'craft-cursor';
    cursor.hidden = true;
    const list = create('tooltip', host);
    list.id = 'craft-picker';
    list.dataset.ui = '';
    list.dataset.keywords = '';
    list.hidden = true;
    markAsPanel(list);
    // A row that was clicked would keep the focus, and Space, which also dodges, would click it again.
    list.addEventListener('mousedown', (event) => event.preventDefault());
    const title = create('title', list);
    const about = create('about', list);
    let rows: { place: number; row: HTMLButtonElement }[] = [];

    let inventory: Inventory | undefined;
    /** With the affixes that only roll for the player's class. */
    let opened = content;
    /** What is being used, and on what, by their ids. */
    let toolId: number | undefined;
    let targetId: number | undefined;
    let shownTool: Item | undefined;
    let shownTarget: Item | undefined;
    /** The places of the affixes on the item, in the order listed. It stays the same while they turn. */
    let order: readonly number[] = [];
    /** The place that was turned last, and what was there before. */
    let turned: { place: number; was: RolledAffix } | undefined;
    /** Closes the list on its own, once the last memento is used up and it only shows what that did. */
    let closing: ReturnType<typeof setTimeout> | undefined;
    /** Which items it could be used on, worked out once for what is carried. */
    let usable: ReadonlySet<number> | undefined;

    const findTool = () => inventory?.bag.find(({ item }) => item.id === toolId)?.item;
    const listTargets = (): Item[] =>
        inventory ? [...inventory.bag.map(({ item }) => item), ...getWornItems(inventory)] : [];

    const findUsable = (tool: Item): ReadonlySet<number> =>
        new Set(
            listTargets()
                .filter((item) => canCraft(opened, tool, item))
                .map(({ id }) => id),
        );

    const closeList = () => {
        clearTimeout(closing);
        closing = undefined;
        targetId = shownTarget = turned = undefined;
        list.hidden = true;
        cursor.hidden = toolId === undefined;
    };
    const stop = () => {
        toolId = shownTool = usable = undefined;
        closeList();
    };

    /** Leaves the list there for a moment with what the last memento did, though there is nothing left to use. */
    const showResult = (tool: Item, item: Item) => {
        toolId = targetId = usable = undefined;
        drawRows(tool, item, true);
        clearTimeout(closing);
        closing = setTimeout(stop, RESULT_MS);
    };
    const leaveResult = () => {
        if (closing !== undefined) stop();
    };
    list.addEventListener('pointerleave', leaveResult);
    window.addEventListener('pointerdown', leaveResult, { capture: true });

    const addLines = (parent: HTMLElement, className: string, lines: readonly string[]) => {
        const element = create(className, parent);
        for (const text of lines)
            appendKeywordText(create('line', element), text, getKeywords(content), {
                asNamed: true,
            });
        return element;
    };
    /** What is new about an item then, a range for what has yet to roll. */
    const describeChanges = (item: Item, { affixes }: CraftOutcome): string[] =>
        affixes
            .filter((one) => !item.affixes?.some((old) => old === one))
            .flatMap((one) =>
                one.value === undefined
                    ? describeRange(content, item, one.id, one.tier)
                    : describeAffix(content, item, one).map(({ text }) => text),
            );
    /** What each outcome of using it on an affix would be. */
    const addOutcomes = (
        row: HTMLElement,
        item: Item,
        chosen: RolledAffix,
        outcomes: readonly CraftOutcome[],
    ) => {
        const [only] = outcomes;
        const after = create('after', row);
        if (!only) {
            create('none', after, 'Nothing to change');
            return;
        }
        // It may be about the others instead.
        const isAboutIt = !only.affixes.includes(chosen);
        if (outcomes.length === 1 && isAboutIt) {
            addLines(after, 'lines', describeChanges(item, only));
            return;
        }
        create('any', after, isAboutIt ? `One of ${outcomes.length}` : 'Changes the others');
        if (outcomes.length > MOST_LISTED) return;
        // Beside the list, for the row that the pointer is on, as there may be many.
        const all = create('outcomes', row);
        for (const outcome of outcomes) {
            const one = create('outcome', all);
            addLines(one, 'lines', describeChanges(item, outcome));
            if (outcomes.length > 1) create('chance', one, `${Math.round(outcome.chance * 100)}%`);
        }
    };

    /** When the list opened or a row last changed, which a second click right after can't have been meant for. */
    let changedAt = -Infinity;
    /** What it was used on as a whole, by the item's id, with what it had then. */
    const asked = new Map<number, { affixes: string; at: number }>();
    /** As it was when an affix was last chosen, until the server answers with one fewer. */
    let used: { tool: Item; at: number } | undefined;
    const listIds = ({ affixes = [] }: Item) => affixes.map(({ id }) => id).join();

    /** Uses it on a whole item, once for each click that could be meant so. */
    const useOn = (tool: Item, item: Item) => {
        const now = performance.now();
        const affixes = listIds(item);
        const before = asked.get(item.id);
        const isWaiting = before?.affixes === affixes && now - before.at < ANSWER_MS;
        if (isWaiting || now - changedAt < REACTION_MS) return;
        asked.set(item.id, { affixes, at: now });
        act({ type: 'craft', tool: tool.id, item: item.id, affix: null });
    };

    const fitOutcomes = (row: HTMLElement) => {
        const all = row.querySelector<HTMLElement>('.outcomes');
        if (!all) return;
        all.style.translate = '';
        const { bottom, top } = all.getBoundingClientRect();
        const over = Math.min(bottom + MARGIN - window.innerHeight, top - MARGIN);
        if (over > 0) all.style.translate = `0 ${-over}px`;
    };

    /** The rows stay while their affixes turn, so that one can go on clicking on the same one. */
    const makeRows = () => {
        title.textContent = about.textContent = '';
        list.replaceChildren(title, about);
        rows = order.map((place) => {
            const row = document.createElement('button');
            // What it could turn into starts beside the row, and moves up as far as it has to.
            row.addEventListener('pointerenter', () => {
                fitOutcomes(row);
            });
            row.addEventListener('click', () => {
                const affix = shownTarget?.affixes?.[place];
                if (!affix || toolId === undefined || targetId === undefined) return;
                const [now, tool] = [performance.now(), findTool()];
                const isWaiting = tool === used?.tool && now - (used?.at ?? 0) < ANSWER_MS;
                if (isWaiting || now - changedAt < REACTION_MS) return;
                used = tool && { tool, at: now };
                turned = { place, was: affix };
                act({ type: 'craft', tool: toolId, item: targetId, affix: affix.id });
            });
            list.append(row);
            return { place, row };
        });
    };
    const drawRows = (tool: Item, item: Item, isUsedUp = false) => {
        const { name } = getItemDef(content, tool.kind);
        title.textContent = isUsedUp ? name : `${name} × ${getCount(tool)}`;
        about.textContent = getItemName(content, item).name;
        for (const { place, row } of rows) {
            const rolled = item.affixes?.[place];
            const def = rolled && findAffixDef(content, rolled.id);
            row.hidden = !def;
            if (!rolled || !def) continue;
            const outcomes = isUsedUp ? [] : listOutcomes(opened, tool, item, rolled.id);
            const was = turned?.place === place && turned.was;
            const isTurned = was && (was.id !== rolled.id || was.value !== rolled.value);
            row.className = `turn ${def.kind}`;
            row.dataset.affix = rolled.id;
            row.disabled = outcomes.length === 0;
            row.toggleAttribute('data-turned', isTurned);
            row.replaceChildren();
            const lines = describeAffix(content, item, rolled).map(({ text }) => text);
            const before = addLines(row, 'before lines', lines);
            if (isTurned) {
                const old = describeAffix(content, item, was).map(({ text }) => text);
                addLines(before, 'was', [`Was: ${old.join(', ')}`]);
            }
            create('arrow', row, outcomes.length > 0 ? '→' : '');
            if (!isUsedUp) addOutcomes(row, item, rolled, outcomes);
            // The pointer may be on it already.
            fitOutcomes(row);
        }
    };

    const move = (pointer: Vec2) => {
        cursor.style.left = `${pointer.x + 6}px`;
        cursor.style.top = `${pointer.y + 6}px`;
    };

    return {
        /** Whether something is being used. */
        get isUsing() {
            return toolId !== undefined;
        },
        /** Whether an affix is being chosen. */
        get isChoosing() {
            return targetId !== undefined;
        },
        /** Whether the list covers what is under it. */
        get isListOpen() {
            return !list.hidden;
        },
        /** What it could be used on, while something is being used. */
        get usable() {
            return usable;
        },
        /** Takes something from the bag to use it. */
        start(tool: Item, pointer: Vec2): void {
            stop();
            toolId = tool.id;
            usable = findUsable(tool);
            cursor.replaceChildren(createItemIcon(content, tool.kind, 0, CURSOR_SIZE));
            cursor.hidden = false;
            move(pointer);
        },
        stop,
        closeList,
        move,
        /** Uses it on an item, or shows what it could do to each of its affixes. */
        choose(item: Item, pointer: Vec2): void {
            const tool = findTool();
            if (!tool || !usable?.has(item.id)) return;
            if (getItemDef(content, tool.kind).memento?.picks === 'item') {
                useOn(tool, item);
                return;
            }
            const affixes = item.affixes ?? [];
            order = sortAffixes(content, item).map((one) => affixes.indexOf(one));
            turned = undefined;
            clearTimeout(closing);
            closing = undefined;
            [targetId, shownTarget, shownTool] = [item.id, item, tool];
            makeRows();
            drawRows(tool, item);
            list.hidden = false;
            // It would cover what one reads, and the title says what it is.
            cursor.hidden = true;
            changedAt = performance.now();
            const { width, height } = list.getBoundingClientRect();
            const left = pointer.x - width - OFFSET;
            const top = Math.min(pointer.y - height / 2, window.innerHeight - height - MARGIN);
            list.style.left = `${Math.max(MARGIN, left)}px`;
            list.style.top = `${Math.max(MARGIN, top)}px`;
        },
        /** Call whenever it may have changed. What is used may be gone, and what it is used on another. */
        update(now: Inventory | undefined, who: ActorKind): void {
            const isSame = now === inventory;
            inventory = now;
            opened = openFor(content, who);
            if (toolId === undefined || isSame) return;
            for (const item of listTargets()) {
                const before = asked.get(item.id);
                if (!before || before.affixes === listIds(item)) continue;
                asked.delete(item.id);
                changedAt = performance.now();
            }
            const tool = findTool();
            const targets = listTargets();
            if (!tool) {
                const changed = targets.find(({ id }) => id === targetId);
                if (turned && shownTool && changed && changed !== shownTarget)
                    showResult(shownTool, changed);
                else stop();
                return;
            }
            usable = findUsable(tool);
            if (targetId === undefined) return;
            const target = targets.find(({ id }) => id === targetId);
            if (!target) closeList();
            else if (target !== shownTarget || tool !== shownTool) {
                [shownTarget, shownTool] = [target, tool];
                drawRows(tool, target);
                changedAt = performance.now();
            }
        },
    };
}
