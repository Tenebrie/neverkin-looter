import { REPORT } from './bindings.ts';
import { create, markAsPanel } from './elements.ts';

/** Where the card game is served, next to this one. See `scripts/cardGame.ts`. */
export const CARDS_PATH = '/cards/';

const RESULTS = ['won', 'lost', 'drew'] as const;
type CardResult = (typeof RESULTS)[number];

/** What the bartender says of how the last match went. */
const REMARKS: Record<CardResult, string> = {
    won: 'Beaten at my own bar. Again?',
    lost: 'House always wins. Again?',
    drew: 'A draw. Nobody pays, nobody drinks.',
};

type CardMessage = { result: CardResult } | { leave: true };

/** What the card game says, or undefined if it is something else. */
export function readCardMessage(data: unknown): CardMessage | undefined {
    if (typeof data !== 'object' || data === null) return undefined;
    const { from, result, leave } = data as Record<string, unknown>;
    if (from !== 'cards') return undefined;
    if (leave === true) return { leave };
    const known = RESULTS.find((one) => one === result);
    return known && { result: known };
}

/** How long the bartender looks for the cards. */
const LOOKING_MS = 4000;

/** Without the card game, other pages may answer at its address, so what it says counts. */
const isServed = async () => {
    try {
        const signal = AbortSignal.timeout(LOOKING_MS);
        const response = await fetch(`${CARDS_PATH}health`, { signal });
        return response.ok && (await response.text()) === 'Still alive';
    } catch {
        return false;
    }
};

interface Guest {
    cards?: HTMLIFrameElement;
}

export interface CardTable {
    readonly isOpen: boolean;
    /** Sits down at the table under this name. The cards follow once they are found. */
    open(name: string): void;
    close(): void;
}

/**
 * The table at the bar. The card game on it is a whole game of its own, in a frame, with its own server.
 * It tells us how a match went, and when the player wants to leave.
 */
export function createCardTable(
    host: HTMLElement,
    { say, onToggle }: { say: (text: string) => void; onToggle: () => void },
): CardTable {
    const table = create('', host);
    table.id = 'card-table';
    table.dataset.ui = '';
    markAsPanel(table);
    table.hidden = true;
    const bar = create('bar', table);
    const remark = create('remark', bar);
    const leave = document.createElement('button');
    leave.type = 'button';
    leave.textContent = 'Leave the table';
    bar.append(leave);
    /** Who sits there, with the cards once they are found. Everyone who sits down is a new one. */
    let seated: Guest | undefined;

    const close = () => {
        if (!seated) return;
        // Its sounds and its connection go with it.
        seated.cards?.remove();
        seated = undefined;
        table.hidden = true;
        window.focus();
        onToggle();
    };
    /** Whether the keys are the table's, rather than those of a box over it, such as for reports. */
    const hasKeys = (target: EventTarget | null) =>
        target === null || target === document.body || table.contains(target as Node);
    const giveKeys = ({ cards } = seated ?? {}) => cards?.contentWindow?.focus();

    leave.addEventListener('click', close);
    // The cards keep the keys when something beside them is clicked.
    bar.addEventListener('mousedown', (event) => event.preventDefault());
    window.addEventListener('message', ({ source, origin, data }) => {
        const cards = seated?.cards;
        if (!cards || source !== cards.contentWindow || origin !== location.origin) return;
        const message = readCardMessage(data);
        if (!message) return;
        if ('leave' in message) close();
        else remark.textContent = REMARKS[message.result];
    });
    // What is pressed out here belongs to the cards, which know best what Escape means in a match.
    window.addEventListener(
        'keydown',
        (event) => {
            if (!seated || event.code === REPORT.code || !hasKeys(event.target)) return;
            event.stopImmediatePropagation();
            if (event.code === 'Escape' && !seated.cards) close();
            else if (event.code === 'Escape' || event.target !== leave) giveKeys();
        },
        { capture: true },
    );

    const deal = (name: string) => {
        const cards = document.createElement('iframe');
        cards.title = 'Gwent';
        cards.allow = 'autoplay; fullscreen';
        const names = new URLSearchParams({ player: name, opponent: 'The bartender' });
        cards.src = `${CARDS_PATH}?${names}`;
        cards.addEventListener('load', () => {
            if (hasKeys(document.activeElement)) giveKeys();
            // Something may be wrong with the cards too.
            cards.contentWindow?.addEventListener('keydown', (event) => {
                if (event.code !== REPORT.code) return;
                event.preventDefault();
                window.dispatchEvent(new KeyboardEvent('keydown', { code: event.code }));
            });
        });
        table.append(cards);
        return cards;
    };

    return {
        get isOpen() {
            return seated !== undefined;
        },
        open(name) {
            if (seated) return;
            const guest: Guest = {};
            seated = guest;
            remark.textContent = 'Now where did I put the cards…';
            table.hidden = false;
            onToggle();
            void isServed().then((isThere) => {
                // Gone again, and maybe back as someone else.
                if (seated !== guest) return;
                if (isThere) {
                    remark.textContent = 'Fancy a round of Gwent?';
                    guest.cards = deal(name);
                } else {
                    close();
                    say('The bartender can’t find the cards');
                }
            });
        },
        close,
    };
}
