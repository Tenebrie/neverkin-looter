/** In characters as people count them, more or less, rather than in bytes. */
export const MAX_CHARACTER_NAME = 24;

/**
 * Control characters, halves of characters, line breaks, and marks that turn the direction of the text
 * around them.
 */
const DISRUPTIVE = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u;
/** Some count as letters or symbols, such as the Hangul filler and the blank Braille pattern. */
const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\u2800]/gu;

/**
 * What someone typed as the name of a character, without the space around it, or undefined if it can't
 * be one. It is text from outside all the same, so it never belongs in HTML.
 */
export function toCharacterName(typed: string): string | undefined {
    // Long texts are not looked at any closer.
    if (typed.length > MAX_CHARACTER_NAME * 8) return undefined;
    const name = typed.normalize('NFC').trim();
    const isAllowed =
        [...name].length <= MAX_CHARACTER_NAME &&
        VISIBLE.test(name.replace(INVISIBLE, '')) &&
        !DISRUPTIVE.test(name);
    return isAllowed ? name : undefined;
}
