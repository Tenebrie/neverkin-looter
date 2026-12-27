/**
 * Puts texts one after another. The game's texts have no full stop when they are a single sentence, so each
 * gets the one that it lacks once there is another.
 */
export function joinSentences(...texts: readonly (string | undefined)[]): string {
    const given = texts.filter((text) => text !== undefined && text !== '');
    if (given.length < 2) return given[0] ?? '';
    return given.map((text) => (/[.!?…]$/.test(text!) ? text : `${text}.`)).join(' ');
}
