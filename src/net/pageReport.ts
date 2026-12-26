import { isCount, isNumber, isRecord, isText, toAll } from './messageChecks.ts';
import { JPEG_DATA_URL } from './protocol.ts';

// A problem with a page that is a tool, such as a workshop, reported with F8 as those in the game are.

/** An error on the page, as `collectPageErrors` keeps it. */
export interface ReportedError {
    at: string;
    message: string;
    times?: number;
    stack?: string;
}

/** `Entry` is what the page's draft is made of. */
export interface PageReport<Entry> {
    note: string;
    /** A JPEG data URL of the page, unless it couldn't be drawn, for which `captureError` has the reason. */
    image?: string;
    client: {
        /** With the view and what is chosen in it. */
        url: string;
        window: string;
        pixelRatio: number;
        browser: string;
        errors: readonly ReportedError[];
        captureError?: string;
    };
    draft: readonly Entry[];
}

const [MAX_ERRORS, MAX_ENTRIES] = [200, 2000];

function toReportedError(value: unknown): ReportedError | undefined {
    if (!isRecord(value)) return undefined;
    const { at, message, times, stack } = value;
    if (!isText(at) || !isText(message)) return undefined;
    if ((times !== undefined && !isCount(times)) || (stack !== undefined && !isText(stack)))
        return undefined;
    return { at, message, ...(times !== undefined && { times }), ...(stack && { stack }) };
}

/** A copy with nothing but what belongs in it, or undefined for anything malformed. */
export function toPageReport<Entry>(
    value: Record<string, unknown>,
    toEntry: (entry: unknown) => Entry | undefined,
): PageReport<Entry> | undefined {
    const { note, image, client } = value;
    if (!isText(note) || !isRecord(client)) return undefined;
    if (image !== undefined && !(typeof image === 'string' && image.startsWith(JPEG_DATA_URL)))
        return undefined;
    const { url, window, pixelRatio, browser, captureError } = client;
    const errors = toAll(client.errors, MAX_ERRORS, toReportedError);
    const draft = toAll(value.draft, MAX_ENTRIES, toEntry);
    if (!errors || !draft || !isNumber(pixelRatio)) return undefined;
    if (!isText(url) || !isText(window) || !isText(browser)) return undefined;
    if (captureError !== undefined && !isText(captureError)) return undefined;
    return {
        ...{ note, draft },
        ...(image !== undefined && { image }),
        client: {
            ...{ url, window, pixelRatio, browser, errors },
            ...(captureError !== undefined && { captureError }),
        },
    };
}
