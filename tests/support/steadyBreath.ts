import { afterEach, beforeEach, vi } from 'vitest';

/**
 * Has every model in a test file breathe in step. In the game each starts at a random moment, which
 * would blur a comparison of two of them.
 */
export function steadyBreath(): void {
    beforeEach(() => void vi.spyOn(Math, 'random').mockReturnValue(0.5));
    afterEach(() => void vi.restoreAllMocks());
}
