import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
    DEFAULT_INSPECTIONS,
    DEFAULT_SHEET,
    listModelFiles,
    MODEL_SHEET_USAGE,
    nameInspections,
    parseModelSheetArgs,
} from './modelSheetInputs.ts';

describe('parseModelSheetArgs', () => {
    it('takes files and folders, and writes to the default sheet unless told otherwise', () => {
        expect(parseModelSheetArgs(['a.glb', 'models'])).toEqual({
            inputs: ['a.glb', 'models'],
            isInspection: false,
            out: DEFAULT_SHEET,
        });
        expect(parseModelSheetArgs(['a.glb', '--out', 'logs/x.png'])).toEqual({
            inputs: ['a.glb'],
            isInspection: false,
            out: 'logs/x.png',
        });
    });

    it('inspects into a folder of its own unless told otherwise', () => {
        expect(parseModelSheetArgs(['--inspect', 'a.glb'])).toEqual({
            inputs: ['a.glb'],
            isInspection: true,
            out: DEFAULT_INSPECTIONS,
        });
        expect(parseModelSheetArgs(['a.glb', '--inspect', '--out', 'logs/x'])).toMatchObject({
            isInspection: true,
            out: 'logs/x',
        });
    });

    it('says how to use it when nothing is named', () => {
        expect(() => parseModelSheetArgs([])).toThrow(MODEL_SHEET_USAGE);
        expect(() => parseModelSheetArgs(['--out', 'x.png'])).toThrow(MODEL_SHEET_USAGE);
    });
});

describe('listModelFiles', () => {
    let folder: string;
    beforeEach(() => {
        folder = mkdtempSync(join(tmpdir(), 'entailorment-models-'));
        mkdirSync(join(folder, 'trial', 'old'), { recursive: true });
        for (const name of ['trial/stall.glb', 'trial/bollard.GLB', 'trial/old/crate.glb'])
            writeFileSync(join(folder, name), '');
        for (const name of ['trial/stall.json', 'trial/thumbs.png'])
            writeFileSync(join(folder, name), '');
    });
    afterEach(() => rmSync(folder, { recursive: true, force: true }));

    it('finds the GLB files in folders and their subfolders, sorted, and nothing else', () => {
        expect(listModelFiles([join(folder, 'trial')])).toEqual([
            join(folder, 'trial/bollard.GLB'),
            join(folder, 'trial/old/crate.glb'),
            join(folder, 'trial/stall.glb'),
        ]);
    });

    it('keeps the order of the inputs, and lists each file once', () => {
        const stall = join(folder, 'trial/stall.glb');
        expect(
            listModelFiles([stall, join(folder, 'trial/old'), `${folder}/trial/./stall.glb`]),
        ).toEqual([stall, join(folder, 'trial/old/crate.glb')]);
    });

    it('refuses what is missing, what is no model, and folders without models', () => {
        expect(() => listModelFiles([join(folder, 'nothing.glb')])).toThrow('No such file');
        expect(() => listModelFiles([join(folder, 'trial/stall.json')])).toThrow('Not a GLB file');
        mkdirSync(join(folder, 'empty'));
        expect(() => listModelFiles([join(folder, 'empty')])).toThrow('No GLB files');
    });
});

describe('nameInspections', () => {
    it('names each by its file, and numbers the later ones of the same name', () => {
        expect(
            nameInspections(['trial/stall.glb', 'trial/bollard.GLB', 'old/stall.glb', 'stall.glb']),
        ).toEqual(['stall', 'bollard', 'stall-2', 'stall-3']);
    });
});
