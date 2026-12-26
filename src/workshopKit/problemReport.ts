import { collectPageErrors } from '../client/pageErrors.ts';
import { createReportBox } from '../client/reportBox.ts';
import { capturePage } from '../client/reportCapture.ts';
import type { PageReport } from '../net/pageReport.ts';
import { MAX_TEXT } from '../net/messageChecks.ts';

const cut = (text: string) => text.slice(0, MAX_TEXT);

/**
 * Reports a problem with a workshop itself, with the game's own box: a note, a picture of the page and
 * the draft as they are when it opens. The draft stays as it is. `say` hears how it went.
 */
export function createProblemReport<Entry>(
    {
        listDraft,
        send: sendReport,
    }: {
        listDraft: () => readonly Entry[];
        /** Returns the name that the server kept it under, or null if it couldn't. */
        send: (report: PageReport<Entry>) => Promise<{ name: string | null }>;
    },
    say: (text: string) => void,
) {
    const getPageErrors = collectPageErrors();
    let focused: Element | null = null;
    /** A second one could neither be told apart nor get back what was typed. */
    let isSending = false;
    const box = createReportBox(document.body, () => {
        if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
    });

    const describePage = (): PageReport<Entry>['client'] => ({
        url: cut(window.location.href),
        window: `${window.innerWidth}x${window.innerHeight}`,
        pixelRatio: window.devicePixelRatio,
        browser: cut(navigator.userAgent),
        errors: getPageErrors().map(({ message, stack, ...error }) => ({
            ...error,
            message: cut(message),
            ...(stack !== undefined && { stack: cut(stack) }),
        })),
    });

    const open = (report: Promise<Omit<PageReport<Entry>, 'note'>>, typed?: string) => {
        focused = document.activeElement;
        const send = async (note: string) => {
            isSending = true;
            say('Sending the report');
            try {
                const { name } = await sendReport({ note, ...(await report) });
                if (name === null) throw new Error('The server couldn’t write the files');
                say(`Report saved: ${name}`);
            } catch (error) {
                const text = `The report was not saved: ${(error as Error).message}`;
                say(text);
                open(report, note);
                box.mention(text);
            } finally {
                isSending = false;
            }
        };
        box.open((note) => void send(cut(note)), typed);
        void report.then(({ image }) => {
            if (image === undefined) box.mention('There is no picture, as the page can’t be drawn');
        });
    };

    return {
        get hasDraft() {
            return box.hasDraft;
        },
        /** Opens the box, unless it is open or its last report is still on its way. */
        start(): void {
            if (box.isOpen || isSending) return;
            const client = describePage();
            const draft = listDraft();
            const report = capturePage((element) => element.id === 'report').then(
                (image) => ({ image, client, draft }),
                (error: unknown) => {
                    console.warn('The report has no picture:', error);
                    return { client: { ...client, captureError: cut(String(error)) }, draft };
                },
            );
            open(report);
        },
    };
}
