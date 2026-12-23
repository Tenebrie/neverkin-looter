import { afterEach, beforeEach, expect, vi } from 'vitest';

// Has the models in every test of one breathe in step. In the game each starts at a random moment,
// which would blur a comparison of two of them. Set up in vitest.config.ts, so none can forget it.

const isOfModel = () => /render\/three\/.*Model\.test\.ts$/.test(expect.getState().testPath ?? '');

beforeEach(() => {
    if (isOfModel()) vi.spyOn(Math, 'random').mockReturnValue(0.5);
});
afterEach(() => {
    if (isOfModel()) vi.restoreAllMocks();
});
