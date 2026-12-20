import { setImmediate } from 'node:timers/promises';
import type { Host } from '../../src/sim/simulation.ts';

/** Runs a simulation in tests, where any problem should fail the test. */
export const strictHost: Host = {
    settle: () => setImmediate(),
    onError(error) {
        throw error;
    },
    onDisagreement(disagreement) {
        throw new Error(`Unexpected disagreement: ${JSON.stringify(disagreement)}`);
    },
};
