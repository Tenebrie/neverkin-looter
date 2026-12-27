import type { ListedCharacter, NewCharacter, Refusal } from '../net/protocol.ts';
import { MAX_CHARACTERS, MAX_PLAYERS } from '../net/protocol.ts';
import { MAX_CHARACTER_NAME, toCharacterName } from '../net/characterName.ts';
import type { Content } from '../sim/content.ts';
import { findActorDefOfKind } from '../sim/content.ts';
import type { IconPath } from '../sim/iconPath.ts';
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
    icon?: IconPath;
    color?: number;
}

/** The classes to choose from. */
export const listClasses = (content: Content): Option[] =>
    Object.entries(content.classes ?? {}).map(
        ([value, { name = value, description = '', look, skills = [] }]) => {
            // Its first skill stands for it.
            const icon = content.skills[skills[0] ?? '']?.icon;
            return {
                ...{ value, name, description },
                ...(icon !== undefined && { icon }),
                ...(look && { color: look.color }),
            };
        },
    );

/** What a class can do, in the order in which it learns it. */
export const listClassSkills = (content: Content, kind: string): Option[] =>
    (content.classes?.[kind]?.skills ?? []).map((value) => {
        const { name = value, icon } = content.skills[value] ?? {};
        return { value, name, description: '', ...(icon !== undefined && { icon }) };
    });

/** The bodies that a class can have, in the same order for every class. */
export const listBodies = (content: Content, kind: string): Option[] =>
    Object.entries(content.bodies ?? {})
        .filter(([value]) => content.classes?.[kind]?.bodies.includes(value))
        .map(([value, { name = value, description = '' }]) => ({ value, name, description }));

const GENDER_NAMES: Readonly<Record<Gender, string>> = {
    female: 'Female',
    male: 'Male',
    nonbinary: 'Non-binary',
};
/** Venus, Mars, and the circle with a crossed stem. The hole and the ring are one path each. */
const GENDER_ICONS: Readonly<Record<Gender, string>> = {
    female: 'M12 1.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13zM12 3.9a4.1 4.1 0 1 1 0 8.2a4.1 4.1 0 1 1 0-8.2zM10.8 14.4h2.4v2.7h3v2.4h-3v3h-2.4v-3h-3v-2.4h3z',
    male: 'M9.5 8a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13zM9.5 10.4a4.1 4.1 0 1 1 0 8.2a4.1 4.1 0 1 1 0-8.2zM14.5 2.5h7v7h-2.4v-2.9l-4.7 4.7l-1.7-1.7l4.7-4.7h-2.9z',
    nonbinary:
        'M12 10a6.25 6.25 0 1 0 0 12.500a6.25 6.25 0 1 0 0-12.500zM12 12.400a3.850 3.850 0 1 1 0 7.700a3.850 3.850 0 1 1 0-7.700zM10.800 10.150v-2.250l-2.900 1.700l-1.200-2.100l2.900-1.700l-2.900-1.700l1.200-2.100l2.900 1.700v-3.200h2.400v3.200l2.900-1.700l1.200 2.100l-2.900 1.700l2.900 1.700l-1.200 2.100l-2.900-1.700v2.250z',
};
export const listGenders = (): Option<Gender>[] =>
    GENDERS.map((value) => ({
        ...{ value, name: GENDER_NAMES[value], description: '', icon: GENDER_ICONS[value] },
    }));

/** What is wrong with a name, if anything is. */
export const findNameProblem = (typed: string): string | undefined =>
    toCharacterName(typed) === undefined
        ? `A name has 1 to ${MAX_CHARACTER_NAME} letters or signs`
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
    played: 'Another window plays this character',
    unknown: 'There is no such character',
    tooMany: `You have ${MAX_CHARACTERS} characters already`,
    full: `There are ${MAX_PLAYERS} players in the game already`,
    noCopy: 'Nothing was deleted, because no copy of the saved game could be kept',
    notSaved: 'Nothing was deleted, because the game can’t be saved',
};
