import type { SoundAnswers, SoundRequest } from '../net/soundChanges.ts';
import { parseSoundRequest } from '../net/soundChanges.ts';
import { answerRequests } from './answerRequests.ts';
import type { Monitor } from './game.ts';
import type { SoundChangeLog } from './soundChangeLog.ts';
import type { SpareVerdictLog } from './spareVerdictLog.ts';

/**
 * Answers the page of the sound library: keeps the changes that it sends, what is said about spare sounds, and the votes
 * given there along with those from the game.
 */
export function createSoundDoor(
    log: SoundChangeLog,
    votes: Required<Pick<Monitor, 'saveSoundVote'>>,
    spares: SpareVerdictLog,
) {
    return answerRequests(
        parseSoundRequest,
        (request: SoundRequest): SoundAnswers[keyof SoundAnswers] => {
            if (request.type === 'send')
                return { name: log.save(request.note, request.changes) ?? null };
            if (request.type === 'judge') return { isKept: spares.save(request.verdicts) };
            const { sound, verdict, comment } = request;
            votes.saveSoundVote({ sound, verdict, comment });
            return { isKept: true };
        },
    );
}
