import { to2NameBodyAndGender } from './to2NameBodyAndGender.ts';
import { to3CharacterList } from './to3CharacterList.ts';
import { to4SwordsAndRapiers } from './to4SwordsAndRapiers.ts';
import { to5StatPoints } from './to5StatPoints.ts';
import { to6ChosenSkills } from './to6ChosenSkills.ts';
import { to7StackedItems } from './to7StackedItems.ts';
import { to8Warden } from './to8Warden.ts';
import { to9Vampirism } from './to9Vampirism.ts';
import { to10LootQueue } from './to10LootQueue.ts';
import { to11SettlingBarrier } from './to11SettlingBarrier.ts';

/** Whatever JSON can hold. Migrations know nothing more about a save than that. */
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type JsonRecord = { [key: string]: Json };

/** Brings a save from one format to the next. */
export interface Migration {
    /**
     * The format it leads to and what it is for, such as `to2StashPerCharacter`, which is also the
     * name of its file. Saves list the names of those they went through, so it never changes.
     */
    name: string;
    /**
     * Gets the whole file, and may change it in place. Throws if it can't go on, and then the file
     * stays as it is. What it has to drop or can't place goes into `leftOver`, a list at the top
     * level that is kept but never read, so that a mistake can be put right.
     */
    migrate(save: JsonRecord): JsonRecord;
}

/**
 * Every change of the format since format 1, in order, without gaps. A save goes through all those
 * that it hasn't been through. One that went through others, as on another branch, can't be used.
 *
 * Each is in a file of its own. It works on plain data as it was at the time, and never uses the
 * types or the content of the game, because those move on.
 *
 * One that is on `main` is never changed, and a mistake is corrected by a new one, so that saves of
 * the same format stay alike. The exception is one that loses something: it is fixed in place, as
 * nothing later can bring that back. Saves that already went through it can be loaded again from the
 * copy made before the upgrade.
 */
export const migrations: readonly Migration[] = [
    to2NameBodyAndGender,
    to3CharacterList,
    to4SwordsAndRapiers,
    to5StatPoints,
    to6ChosenSkills,
    to7StackedItems,
    to8Warden,
    to9Vampirism,
    to10LootQueue,
    to11SettlingBarrier,
];

/** The format of a save that went through these. */
export const getFormat = (list: readonly unknown[]): number => list.length + 1;
