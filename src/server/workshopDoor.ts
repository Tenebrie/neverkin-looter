import type { Connection } from '../net/connection.ts';
import type { WorkshopAnswers, WorkshopReport, WorkshopRequest } from '../net/workshopChanges.ts';
import { parseWorkshopRequest } from '../net/workshopChanges.ts';
import { listDrawings, readDrawing } from './drawings.ts';
import type { WorkshopLog } from './workshopLog.ts';

type Answer = WorkshopAnswers[keyof WorkshopAnswers];

/**
 * Answers the item workshop: keeps the changes that it sends, and shows what the image model has
 * drawn, from the folder with its runs. It only ever reads there. `reports` keeps problems with the
 * workshop itself, see `createReportLog`.
 */
export function createWorkshopDoor(
    log: WorkshopLog,
    drawings: string,
    reports: { saveWorkshopReport(report: WorkshopReport): string | undefined },
) {
    const answer = (request: WorkshopRequest): Answer => {
        if (request.type === 'send')
            return { name: log.save(request.note, request.changes) ?? null };
        if (request.type === 'report') return { name: reports.saveWorkshopReport(request) ?? null };
        if (request.type === 'listDrawings')
            return { drawings: listDrawings(drawings, request.item) };
        return { image: readDrawing(drawings, request.run, request.file) ?? null };
    };
    return (connection: Connection): void =>
        connection.onMessage((data) => {
            const request = parseWorkshopRequest(data);
            // Nothing of ours sends anything else.
            if (!request) return connection.close();
            connection.send(JSON.stringify({ id: request.id, ...answer(request) }));
        });
}
