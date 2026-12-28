import type { ChangeVersion } from './changelog.ts';
import { listChanges } from './changelog.ts';

const STORED_AS = 'entailorment-changes-read';

/** Which changes the player has read, by their text. So they stay so wherever a change moves in the file. */
export interface ReadingMarks {
    isRead(text: string): boolean;
    mark(texts: readonly string[], isRead: boolean): void;
}

/**
 * Remembers in the browser what was read. At first, that is everything but the newest version, as nobody has to
 * catch up on what is long there. What the file no longer has stays remembered, as another branch may have it.
 */
export function createReadingMarks(
    storage: Pick<Storage, 'getItem' | 'setItem'>,
    versions: readonly ChangeVersion[],
): ReadingMarks {
    const load = (): Set<string> | undefined => {
        try {
            const stored: unknown = JSON.parse(storage.getItem(STORED_AS) ?? 'null');
            return Array.isArray(stored)
                ? new Set(stored.filter((text): text is string => typeof text === 'string'))
                : undefined;
        } catch {
            return undefined;
        }
    };
    const save = () => storage.setItem(STORED_AS, JSON.stringify([...read]));
    let read = load() ?? new Set<string>();
    if (!load()) {
        read = new Set(listChanges(versions.slice(1)).map(({ text }) => text));
        // Now, so that the newest version is still unread once there is a newer one.
        save();
    }
    return {
        isRead: (text) => read.has(text),
        mark(texts, isRead) {
            // Another tab may have marked something since.
            read = load() ?? read;
            for (const text of texts) {
                if (isRead) read.add(text);
                else read.delete(text);
            }
            save();
        },
    };
}
