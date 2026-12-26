import type { RoomChange } from '../net/roomChanges.ts';
import { describeRoomChange, getRoomTitle } from '../net/roomChanges.ts';
import type { RoomPlan } from '../sim/roomPlan.ts';
import { parseRoom } from '../sim/roomPlan.ts';
import type { ChangeLog } from './changeLog.ts';
import { createChangeLog } from './changeLog.ts';

export type RoomChangeLog = ChangeLog<RoomChange>;

/** Keeps what the rift workshop sends, see `createChangeLog`. */
export const createRoomChangeLog = (
    folder: string,
    getCommit?: () => string | undefined,
    now?: () => Date,
): RoomChangeLog => createChangeLog(folder, 'rift workshop', writeChanges, getCommit, now);

/** A drawing as it is in the code, with what its letters are and what is wrong with it. */
function writeDrawing(room: RoomPlan): string {
    const pieces = Object.entries(room.pieces ?? {}).map(
        ([letter, { prop, fills }]) => `- ${letter}: \`${prop}\`, one for each ${fills}`,
    );
    const problems = parseRoom(room).problems.map(
        ({ row, column, text }) => `- **Not right yet,** row ${row}, column ${column}: ${text}`,
    );
    return [['```', ...room.plan, '```'], pieces, problems]
        .filter(({ length }) => length > 0)
        .map((lines) => lines.join('\n'))
        .join('\n\n');
}

/** A heading for every room that is changed, with how it is drawn now. */
function writeChanges(changes: readonly RoomChange[]): string {
    const sections = [...Map.groupBy(changes, ({ room }) => room)].map(([room, some]) => {
        const lines = some.map((change) => {
            const where = change.type === 'weight' ? `\`${change.place}\`: ` : '';
            return `- ${where}${describeRoomChange(change)}`;
        });
        const drawings = some.flatMap((change) =>
            change.type === 'room' ? [`\n${writeDrawing(change.to)}\n`] : [],
        );
        return `## ${getRoomTitle(room)}, \`${room}\`\n\n${lines.join('\n')}\n${drawings.join('')}`;
    });
    return sections.join('\n');
}
