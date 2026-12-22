import { TICK_RATE } from '../sim/config.ts';
import type { Content } from '../sim/content.ts';
import { getBuffDef } from '../sim/content.ts';
import type { Actor } from '../sim/world.ts';
import { create, createIcon, css, markAsAbout } from './elements.ts';
import { appendKeywordText, getKeywords } from './keywords.ts';
import { makePinnable } from './tooltipPin.ts';

/** A buff's tile, kept while it lasts, so that its tooltip stays open under the pointer. */
interface Tile {
    element: HTMLElement;
    stacks: HTMLElement;
    time: HTMLElement;
}

/**
 * Shows our own buffs. What a class spends, such as sap or a hand of cards, stays in the middle above
 * the skill bar, and the rest come and go in a row of their own over the bar's left end, so that
 * neither moves the other. Both are columns of one grid, so that the row of buffs wraps upwards
 * before it reaches the middle, and never covers what the class spends. Cards lie side by side, like
 * a hand. Hovering a tile says what it is, and the keywords in that can be clicked once it pins.
 * Clicks on tiles go through to the game, so they never get in the way of attacking.
 */
export function createBuffBar(host: HTMLElement, content: Content) {
    const rows = create('', host);
    rows.id = 'buff-rows';
    const others = create('', rows);
    others.id = 'buffs';
    const resources = create('', rows);
    resources.id = 'buff-bar';
    const tiles = new Map<string, Tile>();
    const keywords = getKeywords(content);
    let shown = '';

    const createTile = (name: string, row: HTMLElement): Tile => {
        const { name: title, description, icon, theme, tile: kind } = getBuffDef(content, name);
        const element = create(kind ? `buff ${kind}` : 'buff', row);
        markAsAbout(element, 'buff', name);
        element.style.setProperty('--main', css(theme?.main ?? 0xffffff));
        element.style.setProperty('--hot', css(theme?.hot ?? 0xffffff));
        if (icon !== undefined) element.append(createIcon(icon));
        const stacks = create('stacks', element);
        const time = create('time', element);
        const tooltip = create('tooltip', element);
        tooltip.setAttribute('role', 'tooltip');
        tooltip.dataset.keywords = '';
        makePinnable(element, tooltip);
        create('name', tooltip, title);
        if (description)
            appendKeywordText(create('description', tooltip), description, keywords, {
                ...(title !== undefined && { except: title }),
            });
        return { element, stacks, time };
    };

    const setText = (element: HTMLElement, text: string) => {
        if (element.textContent !== text) element.textContent = text;
    };

    return {
        /** Cheap to call every frame. */
        show({ buffs }: Pick<Actor, 'buffs'>): void {
            const visible = Object.entries(buffs)
                .filter(([name]) => getBuffDef(content, name).name !== undefined)
                .map(([name, { stacks, ticksLeft }]) => ({
                    name,
                    stacks,
                    secondsLeft: Math.ceil(ticksLeft / TICK_RATE),
                    isNext: getBuffDef(content, name).tile === 'nextCard',
                }))
                .sort(
                    (a, b) => Number(a.isNext) - Number(b.isNext) || a.name.localeCompare(b.name),
                );
            const state = visible.map((buff) => Object.values(buff).join()).join(';');
            if (state === shown) return;
            shown = state;
            const unused = new Set(tiles.keys());
            const order = new Map<HTMLElement, HTMLElement[]>([
                [resources, []],
                [others, []],
            ]);
            for (const { name, stacks, secondsLeft } of visible) {
                const { tile: kind, maxStacks = 1 } = getBuffDef(content, name);
                const isCard = kind === 'card' || kind === 'nextCard';
                const isGauge = kind === 'gauge' || kind === 'meter';
                const row = isCard || kind === 'gauge' ? resources : others;
                for (let index = 0; index < (kind === 'card' ? stacks : 1); index++) {
                    const key = `${name}#${index}`;
                    unused.delete(key);
                    let tile = tiles.get(key);
                    if (!tile) {
                        tile = createTile(name, row);
                        tiles.set(key, tile);
                    }
                    order.get(row)?.push(tile.element);
                    if (isGauge)
                        tile.element.style.setProperty('--part', `${(stacks / maxStacks) * 100}%`);
                    // Many stacks are an amount, which a number would only clutter.
                    const showsStacks = !isCard && !isGauge && stacks > 1 && maxStacks < 10;
                    setText(tile.stacks, showsStacks ? `${stacks}` : '');
                    setText(tile.time, Number.isFinite(secondsLeft) ? `${secondsLeft}` : '');
                }
            }
            for (const key of unused) {
                tiles.get(key)?.element.remove();
                tiles.delete(key);
            }
            // Moved only when out of place, so that a tile under the pointer keeps its tooltip.
            for (const [row, elements] of order)
                elements.forEach((element, index) => {
                    const at = row.children[index];
                    if (at !== element) row.insertBefore(element, at ?? null);
                });
        },
    };
}
