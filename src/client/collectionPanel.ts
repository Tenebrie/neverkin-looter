import type { Collection } from '../sim/collection.ts';
import type { Content } from '../sim/content.ts';
import { SEND } from './bindings.ts';
import type { CollectionPage, OutfitView, PageId, PieceView, Section } from './collectionPages.ts';
import { describePages, getPageOf } from './collectionPages.ts';
import { mixColors } from './mixColors.ts';
import { create, css, markAsAbout, markAsPanel, markAsValue } from './elements.ts';
import { createSurfacePainter } from './paint/surfacePainter.ts';
import { createRewardText } from './rewardText.ts';

/** How bright an outfit is painted with nothing of it, and what each part more adds. */
const FAINTEST = 0.06;
const BRIGHTER = 0.5;
/** What an outfit is painted with while nothing of it is there. */
const COLOURLESS = 0x645d84;
/** How bright a card is that is missing, and one that isn't. */
const CARD = { missing: '0.05', collected: '0.4' };

const describeProgress = ({ have, all }: CollectionPage['progress']) => `${have} of ${all}`;

/**
 * The player's collection, on the left of the bag while they are at the tailor's. `onPress` hears of clicks on
 * it, as what is in hand might be meant to be handed in.
 */
export function createCollectionPanel(host: HTMLElement, content: Content, onPress: () => void) {
    const overlay = create('', host);
    overlay.id = 'collection';
    overlay.hidden = true;
    // Its strokes end behind the glass of the bag. Clicks on it still don't toss what is in hand.
    host.querySelector('#inventory')?.before(overlay);
    const panel = create('panel', overlay);
    Object.assign(panel.dataset, { paint: '', quick: '', ui: '', calm: '' });
    markAsPanel(panel);
    const painter = createSurfacePainter(overlay);
    const header = create('header', panel);
    create('title', header, 'The collection');
    const finished = create('finished', header);
    const total = create('total', header);
    markAsValue(total);
    const tabs = create('tabs', panel);
    tabs.setAttribute('role', 'tablist');
    const list = create('list', panel);
    list.dataset.scrolls = '';
    create(
        'hint',
        panel,
        `${SEND.label}+click something in your bag to hand it in. It is used up.`,
    );

    let shown: Collection | undefined;
    let pages: CollectionPage[] = [];
    let current: PageId = 'outfits';

    const addPiece = (parent: HTMLElement, piece: PieceView, className: 'piece' | 'card') => {
        const element = create(className, parent);
        const isCard = className === 'card';
        const isCollected = piece.type === 'known' && piece.isCollected;
        element.dataset.state = isCollected ? 'collected' : 'missing';
        if (isCard)
            Object.assign(element.dataset, {
                spot: 'swipe',
                strength: isCollected ? CARD.collected : CARD.missing,
            });
        const picture = create('picture', element);
        if (piece.type === 'secret') picture.textContent = '?';
        else if (piece.picture === undefined) picture.textContent = '';
        else if (isCollected) {
            const image = document.createElement('img');
            image.src = piece.picture;
            image.alt = '';
            image.draggable = false;
            picture.append(image);
        } else create('outline', picture).style.maskImage = `url("${piece.picture}")`;
        const texts = create('texts', element);
        create('name', texts, piece.type === 'known' ? piece.name : '???');
        if (piece.type === 'known') markAsAbout(element, 'item', piece.kind);
        else create('says', texts, piece.hint);
        if (piece.gives.length > 0) {
            element.dataset.unique = '';
            const gives = create('gives', texts);
            gives.append(...createRewardText(piece.gives));
        }
        return element;
    };

    const addOutfit = (parent: HTMLElement, outfit: OutfitView) => {
        const { id, name, progress, goals, pieces, hue } = outfit;
        const { have, all } = progress;
        const row = create('outfit', parent);
        row.dataset.outfit = id;
        row.dataset.spot = 'swipe';
        // Complete, it is as bright as it gets.
        if (have === all) row.dataset.held = '';
        const share = have / all;
        row.dataset.strength = `${FAINTEST + BRIGHTER * share}`;
        // Its colours come with its pieces.
        row.style.setProperty('--hue', css(mixColors(COLOURLESS, hue ?? COLOURLESS, share)));
        const about = create('about', row);
        create('name', about, name);
        markAsValue(create('count', about, describeProgress(progress)));
        for (const { label, gives, isReached } of goals) {
            const goal = create('goal', about);
            goal.dataset.reached = `${isReached}`;
            create('label', goal, label);
            const amount = create('gives', goal);
            amount.append(...createRewardText(gives));
        }
        const its = create('pieces', row);
        for (const [place, piece] of pieces.entries())
            addPiece(its, piece, 'piece').style.setProperty('--place', `${place}`);
    };

    const addSection = ({ label, outfits, pieces }: Section) => {
        if (label !== undefined) {
            create('section', list, label);
            create('line', list).dataset.spot = 'rule';
        }
        if (outfits.length > 0) {
            const rows = create('outfits', list);
            for (const outfit of outfits) addOutfit(rows, outfit);
        }
        if (pieces.length > 0) {
            const cards = create('cards', list);
            for (const piece of pieces) addPiece(cards, piece, 'card');
        }
    };

    const drawList = () => {
        const page = pages.find(({ id }) => id === current);
        list.replaceChildren();
        list.dataset.page = current;
        for (const section of page?.sections ?? []) addSection(section);
    };
    const drawTabs = () => {
        tabs.replaceChildren(
            ...pages.map(({ id, label, progress }) => {
                const tab = document.createElement('button');
                tab.setAttribute('role', 'tab');
                tab.setAttribute('aria-selected', `${id === current}`);
                Object.assign(tab.dataset, { spot: 'swipe', page: id });
                tab.dataset.strength = id === current ? '0.8' : '0.12';
                create('label', tab, label);
                markAsValue(create('count', tab, describeProgress(progress)));
                tab.addEventListener('click', () => {
                    if (id === current) return;
                    current = id;
                    drawTabs();
                    drawList();
                    list.scrollTop = 0;
                });
                return tab;
            }),
        );
    };
    /** Goes to something that was just handed in, which lights up for a moment. */
    const reveal = (kind: string) => {
        const element = list.querySelector<HTMLElement>(`[data-item="${CSS.escape(kind)}"]`);
        if (!element) return;
        const inside = element.closest<HTMLElement>('.outfit') ?? element;
        const { top, bottom } = inside.getBoundingClientRect();
        const room = list.getBoundingClientRect();
        if (top < room.top || bottom > room.bottom)
            list.scrollTop += (top + bottom - room.top - room.bottom) / 2;
        element.dataset.fresh = '';
    };

    // Clicks on the list keep the focus where it was, or Space, which also dodges, would press a tab again.
    panel.addEventListener('mousedown', (event) => event.preventDefault());
    panel.addEventListener('pointerdown', (event) => {
        if (event.button === 0) onPress();
    });

    // Its animation in index.html says how long it stays.
    finished.addEventListener('animationend', () => delete finished.dataset.shown);

    return {
        /** Tells them for a moment that they have all of an outfit, by its name in `CollectionDef.outfits`. */
        celebrate(outfit: string): void {
            finished.textContent = `${content.collection?.outfits[outfit]?.name ?? ''} outfit complete`;
            // From the start again, if another was just finished.
            delete finished.dataset.shown;
            void finished.offsetWidth;
            finished.dataset.shown = '';
            const row = list.querySelector<HTMLElement>(`[data-outfit="${CSS.escape(outfit)}"]`);
            if (row) row.dataset.finished = '';
        },
        /** `collection` is the player's while they can see it. Call every frame. */
        show(collection: Collection | undefined, time: number): void {
            if (!collection) {
                overlay.hidden = true;
                delete finished.dataset.shown;
                shown = undefined;
                return;
            }
            const wasHidden = overlay.hidden;
            overlay.hidden = false;
            if (collection !== shown) {
                const before = shown?.kinds;
                const added = collection.kinds.filter((kind) => before && !before.includes(kind));
                shown = collection;
                pages = describePages(content, collection);
                const scrolled = list.scrollTop;
                const [only] = added;
                const page = only !== undefined && added.length === 1 && getPageOf(content, only);
                const isOther = page && page !== current;
                if (page) current = page;
                const have = pages.reduce((sum, { progress }) => sum + progress.have, 0);
                const all = pages.reduce((sum, { progress }) => sum + progress.all, 0);
                total.textContent = describeProgress({ have, all });
                drawTabs();
                drawList();
                list.scrollTop = wasHidden || isOther ? 0 : scrolled;
                if (page && only !== undefined) reveal(only);
            }
            painter.paint(time);
        },
    };
}
