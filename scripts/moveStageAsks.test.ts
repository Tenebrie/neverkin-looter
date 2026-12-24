import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { loadReportedWorld } from '../src/server/reportLog.ts';
import { createMoveStageAsks } from './moveStageAsks.ts';

let logs: string;
beforeEach(() => void (logs = mkdtempSync(join(tmpdir(), 'stage-'))));
afterEach(() => rmSync(logs, { recursive: true, force: true }));

const report = {
    note: 'Her hand is in the skirt',
    image: `data:image/jpeg;base64,${Buffer.from('picture').toString('base64')}`,
    moment: { move: 'plunge', progress: 0.12 },
};

it('keeps a report with its moment and picture among the others, and says that it has no world', () => {
    const { name } = createMoveStageAsks(logs, 'abc1234')['POST /report'](report);
    const folder = join(logs, 'reports', name);
    expect(name).toMatch(/-her-hand-is-in-the$/);
    expect(JSON.parse(readFileSync(join(folder, 'report.json'), 'utf8'))).toEqual({
        ...{ from: 'moves', note: report.note, commit: 'abc1234', moment: report.moment },
    });
    expect(readFileSync(join(folder, 'screenshot.jpg'), 'utf8')).toBe('picture');
    expect(() => loadReportedWorld(folder)).toThrow('no world to load');
});

it('keeps times, and refuses what is neither', () => {
    const asks = createMoveStageAsks(logs, 'abc1234');
    const tried = { slash: { raise: 0.2, hold: 0.1, strike: 0.1, recover: 0.4 } };
    asks['PUT /times'](tried);
    expect(asks['GET /times']()).toEqual(tried);
    expect(() => asks['PUT /times']({ moonwalk: {} })).toThrow();
    expect(asks['GET /times']()).toEqual(tried);
    expect(() => asks['POST /report']({ ...report, image: 'http://x/y.jpg' })).toThrow('JPEG');
    expect(() => asks['POST /report'](undefined)).toThrow();
});
