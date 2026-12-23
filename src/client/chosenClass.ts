const STORED_AS = 'entailorment-class';

/**
 * The class that a test or script wants to play, where the server gives everyone a character at once.
 * Players choose theirs along with their character.
 */
export const getChosenClass = (): string | undefined =>
    localStorage.getItem(STORED_AS) ?? undefined;
