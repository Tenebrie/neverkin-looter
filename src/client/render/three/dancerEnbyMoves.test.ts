import { vi } from 'vitest';
import { testMovesOf } from './testBodyMoves.ts';

testMovesOf(['dancerEnby']);

// Nobody here looks at her dress, and moving it takes longer than all else. `dancerModel.test.ts` tests that.
vi.mock('./dancerDress.ts', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    createDress: () => ({ points: [], dye() {}, update() {} }),
}));
