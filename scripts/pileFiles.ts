import { existsSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { PILE_LIST, PILE_PATH } from '../src/soundLibrary/soundPile.ts';
import { answerFile } from './buildFiles.ts';

/**
 * Where a worktree keeps the sounds of the pile. Not in `public`, as all of that goes into builds. It is here because `npm run play`
 * needs it, which asks for a restart whenever anything changes that it imports, such as a recipe of a sound.
 */
export const PILE_FOLDER = 'soundPile';

const isPileFile = (name: string) =>
    name === PILE_LIST || /^[a-z][a-zA-Z]*-[a-zA-Z0-9]+\.wav$/.test(name);

/**
 * Answers whoever asks for the pile, and says whether that was so. No build has the pile, so whatever serves the
 * workshop asks this first: `npm run dev` and `npm run play`.
 */
export function answerPile(
    request: Pick<IncomingMessage, 'url' | 'headers'>,
    response: ServerResponse,
    folder: string,
): boolean {
    const [path = ''] = (request.url ?? '').split('?');
    if (!path.startsWith(PILE_PATH)) return false;
    const name = path.slice(PILE_PATH.length);
    const file = join(folder, name);
    if (isPileFile(name) && existsSync(file)) answerFile(request, response, file);
    else response.writeHead(404).end();
    return true;
}
