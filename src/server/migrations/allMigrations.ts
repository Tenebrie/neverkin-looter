/** Whatever JSON can hold. Migrations know nothing more about a save than that. */
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type JsonRecord = { [key: string]: Json };

/** Brings a save from one format to the next. */
export interface Migration {
    /** The format it starts from. What it returns is the one after. */
    from: number;
    /**
     * Gets the whole file, and may change it in place. Throws if it can't go on, and then the file
     * stays as it is. What it has to drop or can't place goes into `leftOver`, a list at the top
     * level that is kept but never read, so that a mistake can be put right.
     */
    migrate(save: JsonRecord): JsonRecord;
}

/**
 * Every change of the format, in order, without gaps. A save goes through all those after its own
 * format, and the current one follows from this list.
 *
 * Each is in a file of its own, such as `from1StashPerCharacter.ts`. It works on plain data as it was
 * at the time, and never uses the types or the content of the game, because those move on.
 *
 * One that is on `main` is never changed, and a mistake is corrected by a new one, so that saves of
 * the same format stay alike. The exception is one that loses something: it is fixed in place, as
 * nothing later can bring that back. Saves that already went through it can be loaded again from the
 * copy made before the upgrade.
 */
export const migrations: readonly Migration[] = [];

/** The format that saves have after these. */
export const getFormat = (list: readonly Migration[]): number => list.length + 1;
