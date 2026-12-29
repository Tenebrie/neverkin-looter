import type { SpareVerdict } from '../net/soundChanges.ts';
import type { createSoundDraft } from './soundDraft.ts';

/** Where the browser keeps what the server knows, by sound. */
const STORED_AS = 'entailorment-told-spares';
/** How long nothing may change before it is told, so that a comment is told whole. */
const PAUSE_MS = 1200;

const isSame = (a: SpareVerdict | undefined, b: SpareVerdict | undefined) =>
    a?.decision === b?.decision && a?.comment === b?.comment;

/**
 * Tells the server what the user says about spare sounds, soon after they say it, as nobody expects to have to send
 * that. What couldn't be told is told later, also by the next visit to the page.
 */
export function createSpareTeller(
    draft: Pick<ReturnType<typeof createSoundDraft>, 'list'>,
    storage: Pick<Storage, 'getItem' | 'setItem'>,
    tell: (verdicts: readonly SpareVerdict[]) => Promise<void>,
) {
    const told = new Map<string, SpareVerdict>(
        JSON.parse(storage.getItem(STORED_AS) ?? '[]') as [string, SpareVerdict][],
    );
    let timer: ReturnType<typeof setTimeout> | undefined;

    const listNews = (): SpareVerdict[] => {
        const said = new Map(
            draft
                .list()
                .flatMap(({ change }) =>
                    change.type === 'pile' ? [[change.sound, change] as const] : [],
                ),
        );
        const taken = [...told.values()].filter(
            ({ sound, decision, comment }) =>
                !said.has(sound) && (decision !== 'open' || comment !== ''),
        );
        return [
            ...[...said.values()].filter((one) => !isSame(one, told.get(one.sound))),
            // Taken back, which the server has to hear of too.
            ...taken.map((one) => ({ ...one, decision: 'open' as const, comment: '' })),
        ];
    };
    const flush = async () => {
        const news = listNews();
        if (news.length === 0) return;
        await tell(news);
        for (const one of news) told.set(one.sound, one);
        storage.setItem(STORED_AS, JSON.stringify([...told]));
    };

    return {
        /** To be called whenever the draft may have changed. */
        refresh(): void {
            clearTimeout(timer);
            if (listNews().length > 0)
                timer = setTimeout(() => void flush().catch(() => {}), PAUSE_MS);
        },
    };
}
