import type { Command, Vocabulary } from '../../terminal/defineCommand.ts';
import { createDefiner } from '../../terminal/defineCommand.ts';

/** What commands about the page can use, which run here rather than on the server. */
export interface PageContext {
    known: Vocabulary;
    /** Every command that can be used, also those about the world. */
    commands: readonly Command<never>[];
    clear: () => void;
    /** Closes the terminal, for whatever opens in its place. */
    close: () => void;
}

/** Defines a command about the picture or the terminal itself. */
export const definePageCommand = createDefiner<PageContext>();
