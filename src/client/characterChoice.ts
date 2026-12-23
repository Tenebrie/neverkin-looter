import type { ListedCharacter, NewCharacter, Refusal } from '../net/protocol.ts';
import { MAX_CHARACTERS, MAX_PLAYERS } from '../net/protocol.ts';
import { MAX_CHARACTER_NAME, toCharacterName } from '../net/characterName.ts';
import type { Content } from '../sim/content.ts';
import { findActorDefOfKind } from '../sim/content.ts';
import type { Gender } from '../sim/world.ts';
import { GENDERS } from '../sim/world.ts';
import type { CharacterChoice } from './session.ts';

// What there is to choose, and what a choice means. How it looks is up to `characterScreen.ts`.

const STORED_AS = 'entailorment-character';

/** What this tab played last, so that it goes straight back in after a reload. */
export const getLastCharacter = (): string | undefined =>
    sessionStorage.getItem(STORED_AS) ?? undefined;
/** Remembers what this tab plays, or nothing. */
export function rememberCharacter(id: string | undefined): void {
    if (id === undefined) sessionStorage.removeItem(STORED_AS);
    else sessionStorage.setItem(STORED_AS, id);
}

/** The character to go on with without asking, if it is there and no other window plays it. */
export function findLastCharacter({ list }: CharacterChoice): string | undefined {
    const last = getLastCharacter();
    return list.find(({ id, isPlayed }) => id === last && !isPlayed)?.id;
}

export interface Option<Value extends string = string> {
    value: Value;
    name: string;
    description: string;
}

/** The classes to choose from. */
export const listClasses = (content: Content): Option[] =>
    Object.entries(content.classes ?? {}).map(([value, { name = value, description = '' }]) => ({
        ...{ value, name, description },
    }));

/** The bodies that a class can have, its usual one first. */
export const listBodies = (content: Content, kind: string): Option[] =>
    (content.classes?.[kind]?.bodies ?? []).map((value) => {
        const { name = value, description = '' } = content.bodies?.[value] ?? {};
        return { value, name, description };
    });

const GENDER_NAMES: Readonly<Record<Gender, string>> = {
    female: 'Female',
    male: 'Male',
    nonbinary: 'Non-binary',
};
export const listGenders = (): Option<Gender>[] =>
    GENDERS.map((value) => ({ value, name: GENDER_NAMES[value], description: '' }));

/** What is wrong with a name, if anything is. */
export const findNameProblem = (typed: string): string | undefined =>
    toCharacterName(typed) === undefined
        ? `A name has 1 to ${MAX_CHARACTER_NAME} letters or signs.`
        : undefined;

/** What to ask the server for, or undefined while something is missing or doesn't go together. */
export function toNewCharacter(
    content: Content,
    typed: Record<keyof NewCharacter, string>,
): NewCharacter | undefined {
    const name = toCharacterName(typed.name);
    const gender = GENDERS.find((one) => one === typed.gender);
    const canHave = listBodies(content, typed.class).some(({ value }) => value === typed.body);
    if (name === undefined || !gender || !canHave) return undefined;
    return { name, class: typed.class, body: typed.body, gender };
}

/** What the list says about a character. */
export function describeCharacter(
    content: Content,
    { name, class: kind, level, isPlayed }: ListedCharacter,
): { name: string; note: string } {
    const className = findActorDefOfKind(content, kind)?.name ?? kind;
    const parts = [`Level ${level}`, className, ...(isPlayed ? ['played in another window'] : [])];
    return { name: name ?? className, note: parts.join(', ') };
}

/** What to ask before a character is deleted. */
export function askToDelete(content: Content, character: ListedCharacter): string {
    const { name, note } = describeCharacter(content, character);
    // Names may be shared, so it says all that the list did.
    return `Delete ${name}? ${note}`;
}

/** Why the server said no, for whoever asked. */
export const REFUSALS: Readonly<Record<Refusal, string>> = {
    played: 'Another window plays this character.',
    unknown: 'There is no such character.',
    tooMany: `You have ${MAX_CHARACTERS} characters already.`,
    full: `There are ${MAX_PLAYERS} players in the game already.`,
    noCopy: 'Nothing was deleted, because no copy of the saved game could be kept.',
    notSaved: 'Nothing was deleted, because the game can’t be saved.',
};
