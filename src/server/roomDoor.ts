import type { PageReport } from '../net/pageReport.ts';
import type { RoomAnswers, RoomDraftEntry, RoomRequest } from '../net/roomChanges.ts';
import {
    parseRoomRequest,
    RIFTS_PATH,
    ROOM_CONTROL_PATH,
    ROOM_GAME_PATH,
} from '../net/roomChanges.ts';
import type { Content } from '../sim/content.ts';
import { answerRequests } from './answerRequests.ts';
import type { Monitor } from './game.ts';
import type { RoomChangeLog } from './roomChangeLog.ts';
import { createRoomChangeLog } from './roomChangeLog.ts';
import type { GenerateRoom } from './roomGame.ts';
import type { RoomGames } from './roomGames.ts';
import { createRoomGames } from './roomGames.ts';
import type { RunningServer } from './webSocketServer.ts';

interface RoomReports {
    saveRoomReport(report: PageReport<RoomDraftEntry>): string | undefined;
}

/**
 * Answers the rift workshop: keeps the changes that it sends, and reports on problems with the page itself. `game` is what
 * is played, as in `TerminalAccess`.
 */
export const createRoomDoor = (
    log: RoomChangeLog,
    reports: RoomReports,
    game: string | undefined,
) =>
    answerRequests(parseRoomRequest, (request: RoomRequest): RoomAnswers[keyof RoomAnswers] => {
        if (request.type === 'hello') return { game: game ?? null };
        if (request.type === 'report') return { name: reports.saveRoomReport(request) ?? null };
        return { name: log.save(request.note, request.changes) ?? null };
    });

/** Opens everything that the rift workshop needs of a server. What it sends goes to `folder`. */
export function openRiftWorkshop(
    server: Pick<RunningServer, 'open'>,
    {
        content,
        generateRoom,
        folder,
        reports,
        game,
        getCommit,
        monitor,
    }: {
        content: Content;
        generateRoom: GenerateRoom;
        folder: string;
        reports: RoomReports;
        game?: string | undefined;
        getCommit?: () => string | undefined;
        /** Of the games in it, such as for reports from there. */
        monitor?: Monitor;
    },
): RoomGames {
    const games = createRoomGames(content, generateRoom, monitor);
    server.open(RIFTS_PATH, createRoomDoor(createRoomChangeLog(folder, getCommit), reports, game));
    server.open(ROOM_CONTROL_PATH, (...from) => games.control(...from));
    server.open(ROOM_GAME_PATH, (...from) => games.play(...from));
    return games;
}
