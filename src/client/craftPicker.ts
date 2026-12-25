import { findAffixDef, getItemName } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import type { CraftAction, CraftOutcome } from '../sim/crafting.ts';
import { canCraft, listOutcomes } from '../sim/crafting.ts';
import type { Inventory } from '../sim/inventory.ts';
import { getWornItems } from '../sim/inventory.ts';
import type { Item } from '../sim/items.ts';
import { getItemDef } from '../sim/items.ts';
import { getCount } from '../sim/stacks.ts';
import type { Vec2 } from '../sim/world.ts';
import { create, markAsPanel } from './elements.ts';
import { createItemIcon } from './itemIcon.ts';
import { appendKeywordText, getKeywords } from './keywords.ts';
import { describeRange } from './rolledRange.ts';
import { sortAffixes } from './statOrder.ts';
import { describeAffix } from './statText.ts';

// Using an item on another: it is at the pointer until an item is clicked, and then a list of that item's
// affixes says what each would turn into. It stays open for the next turn, as one rarely winds only once.

/** From the pointer to the list, and from there to the edges of the window, in pixels. */
const OFFSET = 14;
const MARGIN = 8;
/** What is used, next to the pointer, in pixels. */
const CURSOR_SIZE = 44;
/** Less than anyone needs to see what came of a turn, and more than a double click takes, in milliseconds. */
const REACTION_MS = 200;

export type CraftPicker = ReturnType<typeof createCraftPicker>;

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
    /** What is being used, and on what, by their ids. */
    let toolId: number | undefined;
    let targetId: number | undefined;
    let shownTool: Item | undefined;
    let shownTarget: Item | undefined;
    /** The places of the affixes on the item, in the order listed. It stays the same while they turn. */
    let order: readonly number[] = [];
    /** The place that was turned last. */
    let turned: number | undefined;
    /** Which items it could be used on, worked out once for what is carried. */
    let usable: ReadonlySet<number> | undefined;

    const findTool = () => inventory?.bag.find(({ item }) => item.id === toolId)?.item;
    const listTargets = (): Item[] =>
        inventory ? [...inventory.bag.map(({ item }) => item), ...getWornItems(inventory)] : [];

    const findUsable = (tool: Item): ReadonlySet<number> =>
        new Set(
            listTargets()
                .filter((item) => canCraft(content, tool, item))
                .map(({ id }) => id),
        );

    const closeList = () => {
        targetId = shownTarget = turned = undefined;
        list.hidden = true;
        cursor.hidden = toolId === undefined;
    };
    const stop = () => {
        toolId = shownTool = usable = undefined;
        closeList();
    };

    const addLines = (parent: HTMLElement, className: string, lines: readonly string[]) => {
        const element = create(className, parent);
        for (const text of lines)
            appendKeywordText(create('line', element), text, getKeywords(content), {
                asNamed: true,
            });
        return element;
    };
    const addOutcomes = (row: HTMLElement, item: Item, outcomes: readonly CraftOutcome[]) => {
        const [only] = outcomes;
        const after = create('after', row);
        if (!only) {
            create('none', after, 'Nothing else to turn to');
            return;
        }
        if (outcomes.length === 1) {
            addLines(after, 'lines', describeRange(content, item, only.id, only.tier));
            return;
        }
        create('any', after, `One of ${outcomes.length}`);
        // Beside the list, for the row that the pointer is on, as there may be many.
        const all = create('outcomes', row);
        for (const { id, tier, chance } of outcomes) {
            const one = create('outcome', all);
            addLines(one, 'lines', describeRange(content, item, id, tier));
            create('chance', one, `${Math.round(chance * 100)}%`);
        }
    };

    /** When the list opened or a row last changed, which a second click right after can't have been meant for. */
    let changedAt = -Infinity;

    /** The rows stay while their affixes turn, so that one can go on clicking on the same one. */
    const makeRows = () => {
        title.textContent = about.textContent = '';
        list.replaceChildren(title, about);
        rows = order.map((place) => {
            const row = document.createElement('button');
            row.addEventListener('click', () => {
                const affix = shownTarget?.affixes?.[place];
                if (!affix || toolId === undefined || targetId === undefined) return;
                if (performance.now() - changedAt < REACTION_MS) return;
                turned = place;
                act({ type: 'craft', tool: toolId, item: targetId, affix: affix.id });
            });
            list.append(row);
            return { place, row };
        });
    };
    const drawRows = (tool: Item, item: Item) => {
        title.textContent = `${getItemDef(content, tool.kind).name} × ${getCount(tool)}`;
        about.textContent = getItemName(content, item).name;
        for (const { place, row } of rows) {
            const rolled = item.affixes?.[place];
            const def = rolled && findAffixDef(content, rolled.id);
            row.hidden = !def;
            if (!rolled || !def) continue;
            const outcomes = listOutcomes(content, tool, item, rolled.id);
            row.className = `turn ${def.kind}`;
            row.dataset.affix = rolled.id;
            row.disabled = outcomes.length === 0;
            row.toggleAttribute('data-turned', place === turned);
            row.replaceChildren();
            const lines = describeAffix(content, item, rolled).map(({ text }) => text);
            addLines(row, 'before lines', lines);
            create('arrow', row, outcomes.length > 0 ? '→' : '');
            addOutcomes(row, item, outcomes);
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
        /** Shows what it could do to an item. */
        choose(item: Item, pointer: Vec2): void {
            const tool = findTool();
            if (!tool || !usable?.has(item.id)) return;
            const affixes = item.affixes ?? [];
            order = sortAffixes(content, item).map((one) => affixes.indexOf(one));
            turned = undefined;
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
        update(now: Inventory | undefined): void {
            const isSame = now === inventory;
            inventory = now;
            if (toolId === undefined || isSame) return;
            const tool = findTool();
            if (!tool) {
                stop();
                return;
            }
            const targets = listTargets();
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
