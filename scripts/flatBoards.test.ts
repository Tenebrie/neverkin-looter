import { readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { readCorners } from './glbMesh.ts';

const FOLDER = 'public/models/slackwater';
const pieces = readdirSync(FOLDER).filter((file) => file.endsWith('.glb'));

// The game rounds off the edges of flat boards by how far a point is from them. Were these turned the wrong way, as pictures
// are upside down in some programs, every board would look like a trough, and one might only feel that something is off.
it('says how far flat boards reach the way that their surface runs', () => {
    let [boards, along] = [0, 0];
    for (const file of pieces) {
        const edges = readCorners(`${FOLDER}/${file}`, '_EDGES', 3);
        const places = readCorners(`${FOLDER}/${file}`, 'TEXCOORD_0', 2);
        if (edges.length === 0) continue;
        expect(edges.length).toBe(places.length);
        for (let first = 0; first < edges.length; first += 3) {
            const read = (corner: number) => {
                const [low = 0, high = 0, end = 0] = edges[first + corner] ?? [];
                const [u = 0, v = 0] = places[first + corner] ?? [];
                return { low, high, end, u, v };
            };
            // Whatever isn't a board is a metre away from any edge, everywhere.
            if ([0, 1, 2].every((corner) => read(corner).low === 1)) continue;
            boards++;
            for (const [from, to] of [
                [read(0), read(1)],
                [read(1), read(2)],
                [read(2), read(0)],
            ] as const) {
                const across = to.v - from.v;
                expect(to.low - from.low, file).toBeCloseTo(across, 3);
                expect(to.high - from.high, file).toBeCloseTo(-across, 3);
                // Along a board only, as its ends may be askew.
                if (Math.abs(across) > 1e-4) continue;
                along++;
                expect(to.end - from.end, file).toBeCloseTo(from.u - to.u, 3);
            }
        }
    }
    expect(boards).toBeGreaterThan(300);
    expect(along).toBeGreaterThan(300);
});
