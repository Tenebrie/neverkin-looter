import { TICK_RATE } from '../sim/config.ts';
import type { Content } from '../sim/content.ts';
import { isLocked } from '../sim/buffs.ts';
import { getBuffDef } from '../sim/content.ts';
import type { Actor } from '../sim/world.ts';
import { create, createIcon, css, markAsAbout } from './elements.ts';
import { appendKeywordText, getKeywords } from './keywords.ts';
import { showLockBadge } from './lockBadge.ts';
import { createTileColumns, describeStacks, placeTile } from './statusTiles.ts';
import { makePinnable } from './tooltipPin.ts';

/** A buff's tile, kept while it lasts, so that its tooltip stays open under the pointer. */
interface Tile {
    element: HTMLElement;
    stacks: HTMLElement;
    time: HTMLElement;
}

/** The hand from before, without the cards that are gone, and with new ones at its end. */
export function orderHand(
    before: readonly string[],
    now: readonly { name: string; stacks: number }[],
): string[] {
    const left = new Map(now.map(({ name, stacks }) => [name, stacks]));
    const take = (name: string) => {
        const count = left.get(name) ?? 0;
        left.set(name, count - 1);
        return count > 0;
    };
    const kept = before.filter(take);
    return [
        ...kept,
        ...now.flatMap(({ name }) =>
            Array.from({ length: Math.max(0, left.get(name) ?? 0) }, () => name),
        ),
    ];
}

/**
 * Shows our own buffs. What a class spends, such as sap or a hand of cards, is drawn in its orb, and
 * lies there as tiles that can't be seen, which say what it is. The rest come and go in a row in
 * `host`. Hovering a tile says what it is, and the keywords in that can be clicked once it pins.
 * Clicks on tiles go through to the game, so they never get in the way of attacking.
 */
export function createBuffBar(host: HTMLElement, orb: HTMLElement, content: Content) {
    const others = create('', host);
    others.id = 'buffs';
    const resources = create('', orb);
    resources.id = 'buff-bar';
    const tiles = new Map<string, Tile>();
    const keywords = getKeywords(content);
    const columns = createTileColumns(content);
    let shown = '';
    /** The cards in hand, in the order that they came. Only how many there are of each is known. */
    let hand: string[] = [];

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
        /** Cheap to call every frame. Returns the cards in hand, in the order that they came. */
        show({ buffs }: Pick<Actor, 'buffs'>): readonly string[] {
            const visible = Object.entries(buffs)
                .filter(([name]) => getBuffDef(content, name).name !== undefined)
                .map(([name, { stacks, ticksLeft }]) => ({
                    name,
                    stacks,
                    secondsLeft: Math.ceil(ticksLeft / TICK_RATE),
                    isNext: getBuffDef(content, name).tile === 'nextCard',
                    isWaiting: isLocked(content, { buffs }, name),
                }))
                .sort(
                    (a, b) => Number(a.isNext) - Number(b.isNext) || a.name.localeCompare(b.name),
                );
            const isInOrb = (name: string) =>
                ['card', 'nextCard', 'gauge'].includes(getBuffDef(content, name).tile ?? '');
            const places = columns.place(
                visible.map(({ name }) => name).filter((name) => !isInOrb(name)),
                performance.now() / 1000,
            );
            const state = visible.map((buff) => Object.values(buff).join()).join(';');
            if (state === shown) return hand;
            shown = state;
            const unused = new Set(tiles.keys());
            hand = orderHand(
                hand,
                visible.flatMap(({ name, stacks }) =>
                    getBuffDef(content, name).tile === 'card' ? [{ name, stacks }] : [],
                ),
            );
            const order = new Map<HTMLElement, HTMLElement[]>([
                [resources, []],
                [others, []],
            ]);
            for (const { name, stacks, secondsLeft, isWaiting } of visible) {
                const {
                    tile: kind,
                    maxStacks = 1,
                    stacksEndAlone = false,
                } = getBuffDef(content, name);
                const isCard = kind === 'card' || kind === 'nextCard';
                const isGauge = kind === 'gauge' || kind === 'meter';
                const row = isInOrb(name) ? resources : others;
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
                    showLockBadge(tile.element, isWaiting);
                    const place = places.get(name);
                    if (row === others && place) placeTile(tile.element, place);
                    setText(tile.stacks, isCard ? '' : describeStacks(content, name, stacks));
                    // Stacks that end one by one have no one time, and their number says how it goes.
                    const hasTime = Number.isFinite(secondsLeft) && !stacksEndAlone && !isWaiting;
                    setText(tile.time, hasTime ? `${secondsLeft}` : '');
                }
            }
            for (const key of unused) {
                tiles.get(key)?.element.remove();
                tiles.delete(key);
            }
            // Any copy of a card is as good as another.
            const counts = new Map<string, number>();
            const cards = hand.flatMap((name) => {
                const index = counts.get(name) ?? 0;
                counts.set(name, index + 1);
                return tiles.get(`${name}#${index}`)?.element ?? [];
            });
            const inMiddle = order.get(resources) ?? [];
            order.set(resources, [
                ...cards,
                ...inMiddle.filter((element) => !cards.includes(element)),
            ]);
            // Moved only when out of place, so that a tile under the pointer keeps its tooltip.
            for (const [row, elements] of order)
                elements.forEach((element, index) => {
                    const at = row.children[index];
                    if (at !== element) row.insertBefore(element, at ?? null);
                });
            return hand;
        },
    };
}
