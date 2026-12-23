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

/** Without the card game, other pages may answer at its address, so what it says counts. */
const isServed = async () => {
    try {
        const response = await fetch(`${CARDS_PATH}health`);
        return response.ok && (await response.text()) === 'Still alive';
    } catch {
        return false;
    }
};

export interface CardTable {
    readonly isOpen: boolean;
    /** Sits down at the table under this name. */
    open(name: string): Promise<void>;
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
    let frame: HTMLIFrameElement | undefined;
    let isAsking = false;

    const close = () => {
        if (!frame) return;
        // Its sounds and its connection go with it.
        frame.remove();
        frame = undefined;
        table.hidden = true;
        window.focus();
        onToggle();
    };
    leave.addEventListener('click', close);
    window.addEventListener('message', ({ source, origin, data }) => {
        if (!frame || source !== frame.contentWindow || origin !== location.origin) return;
        const message = readCardMessage(data);
        if (!message) return;
        if ('leave' in message) close();
        else remark.textContent = REMARKS[message.result];
    });
    // Only when nothing in the frame has the keys. In there, Escape belongs to the card game.
    window.addEventListener(
        'keydown',
        (event) => {
            if (!frame) return;
            if (event.code === 'Escape') close();
            event.stopImmediatePropagation();
        },
        { capture: true },
    );

    return {
        get isOpen() {
            return frame !== undefined;
        },
        async open(name) {
            if (frame || isAsking) return;
            isAsking = true;
            const isThere = await isServed();
            isAsking = false;
            if (!isThere) return say('The bartender can’t find the cards');
            remark.textContent = 'Fancy a round of Gwent?';
            const opened = document.createElement('iframe');
            opened.title = 'Gwent';
            opened.allow = 'autoplay; fullscreen';
            const names = new URLSearchParams({ player: name, opponent: 'The bartender' });
            opened.src = `${CARDS_PATH}?${names}`;
            opened.addEventListener('load', () => opened.contentWindow?.focus());
            frame = opened;
            table.append(opened);
            table.hidden = false;
            onToggle();
        },
    };
}
