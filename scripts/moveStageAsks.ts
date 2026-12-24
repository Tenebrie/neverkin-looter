import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { JPEG_DATA_URL } from '../src/net/protocol.ts';
import { createReportLog } from '../src/server/reportLog.ts';
import { createMoveTimesFile, toTriedTimes } from './moveTimesFile.ts';

const getCommit = () =>
    execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
        cwd: import.meta.dirname,
        encoding: 'utf8',
    }).trim();

/**
 * What the stage of the moves can ask of its server, see `serveMovePage`: to keep the times that someone
 * tries, and to report a moment. Both land in this folder of logs.
 */
export function createMoveStageAsks(logs: string, commit = getCommit()) {
    const times = createMoveTimesFile(join(logs, 'moveTimes.json'));
    const reports = createReportLog(join(logs, 'reports'), undefined, undefined, commit);
    return {
        'GET /times': () => times.read(),
        'PUT /times': (body: unknown) => {
            const tried = toTriedTimes(body);
            if (!tried) throw new Error('These are no times of moves');
            times.write(tried);
        },
        'POST /report': (body: unknown) => {
            const { note, image, moment } = (body ?? {}) as Record<string, unknown>;
            if (typeof note !== 'string' || typeof image !== 'string')
                throw new Error('A report has a note and a picture');
            if (!image.startsWith(JPEG_DATA_URL) || typeof moment !== 'object' || moment === null)
                throw new Error('A report has a JPEG and says which moment it is');
            const name = reports.saveMoveReport({ note, image, moment: { ...moment } });
            if (name === undefined) throw new Error("The report can't be written");
            return { name };
        },
    };
}
