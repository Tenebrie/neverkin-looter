import type { Connection } from '../net/connection.ts';
import type { SoundAnswers, SoundRequest } from '../net/soundChanges.ts';
import { parseSoundRequest } from '../net/soundChanges.ts';
import type { Monitor } from './game.ts';
import type { SoundChangeLog } from './soundChangeLog.ts';

/**
 * Answers the page of the sound library: keeps the changes that it sends, and the votes given there
 * along with those from the game.
 */
export function createSoundDoor(
    log: SoundChangeLog,
    votes: Required<Pick<Monitor, 'saveSoundVote'>>,
) {
    const answer = (request: SoundRequest): SoundAnswers[keyof SoundAnswers] => {
        if (request.type === 'send')
            return { name: log.save(request.note, request.changes) ?? null };
        const { sound, verdict, comment } = request;
        votes.saveSoundVote({ sound, verdict, comment });
        return { isKept: true };
    };
    return (connection: Connection): void =>
        connection.onMessage((data) => {
            const request = parseSoundRequest(data);
            // Nothing of ours sends anything else.
            if (!request) return connection.close();
            connection.send(JSON.stringify({ id: request.id, ...answer(request) }));
        });
}
