// The pile: sounds that were bought and put aside, for the user to hear again. The game has none of them.

/** A sound on the pile, by the name of its file. */
export interface SpareSound {
    sound: string;
    /** The cue that it was bought for. */
    cue: string;
    /** Why it was put aside. */
    why: string;
    /** Why it can't be heard, such as that it is clipped. */
    problem?: string;
}

/** Undefined where nobody can know what is on it, as whatever serves the page has no pile. */
export type SoundPile = readonly SpareSound[] | undefined;

/** Where its files are, beside those of the game, which are never among them. */
export const PILE_PATH = '/sounds/pile/';
/** The file there that says what is on it. */
export const PILE_LIST = 'pile.json';

/** The name of its file for the mixer, which finds every sound in `/sounds`. */
export const getSpareFile = ({ sound }: Pick<SpareSound, 'sound'>): string => `pile/${sound}`;

/** Asks for what is on the pile. */
export async function loadPile(): Promise<SoundPile> {
    try {
        const response = await fetch(`${PILE_PATH}${PILE_LIST}`);
        return response.ok ? ((await response.json()) as SpareSound[]) : undefined;
    } catch {
        return undefined;
    }
}
