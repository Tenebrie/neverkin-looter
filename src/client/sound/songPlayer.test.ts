import { describe, expect, it } from 'vitest';
import { createSongPlayer } from './songPlayer.ts';
import { lastSale } from './songs/lastSale.ts';
import type { Note, Song } from './songs/song.ts';

const note = (pitch: number, beat = 0): Note => ({
    ...{ instrument: 'keys', lasts: 1, loud: 1 },
    ...{ pitch, beat },
});
/** Its pitches say which part and which bar of it they are from. */
const song: Song = {
    compose: (part, bar, without) => [
        note((part === 'first' ? 100 : 200) + bar),
        ...(without.includes('drum') ? [] : [note(1, 2)]),
    ],
    end: [note(999)],
};

function setup() {
    const heard: { pitch: number | undefined; at: number }[] = [];
    const player = createSongPlayer({ song }, ({ pitch }, at) => heard.push({ pitch, at }));
    /** Goes on from one time to another, at 60 frames per second. */
    const go = (from: number, to: number, part: string, without: string[] = []) => {
        for (let time = from; time < to; time += 1 / 60)
            player.update({ song: 'song', part, without }, time);
    };
    return { heard, player, go };
}

describe('a song', () => {
    it('begins with a bar, and plays every note once and on its beat', () => {
        const { heard, go } = setup();
        go(0.7, 6.1, 'first');
        expect(heard).toEqual([
            { pitch: 100, at: 2 },
            { pitch: 1, at: 3 },
            { pitch: 101, at: 4 },
            { pitch: 1, at: 5 },
            { pitch: 102, at: 6 },
        ]);
    });

    it('goes on to another part with the next bar, and counts from there', () => {
        const { heard, go } = setup();
        go(1.5, 3, 'first');
        go(3, 6.5, 'second');
        expect(heard.map(({ pitch }) => pitch)).toEqual([100, 1, 200, 1, 201]);
    });

    it('leaves out what is broken from the next beat on', () => {
        const { heard, go } = setup();
        go(1.5, 2.5, 'first');
        go(2.5, 5.5, 'first', ['drum']);
        expect(heard.map(({ pitch }) => pitch)).toEqual([100, 101]);
    });

    it('doesn’t catch up on what nobody heard, such as while the page was hidden', () => {
        const { heard, go } = setup();
        go(1.5, 2.2, 'first');
        go(60.1, 60.2, 'first');
        expect(heard).toHaveLength(1);
    });

    it('ends on a beat once whoever sang it is dead, and only then', () => {
        const { heard, player, go } = setup();
        player.finish('song', 1);
        expect(heard).toEqual([]);
        go(1.5, 2.2, 'first');
        player.finish('song', 2.2);
        expect(heard.at(-1)).toEqual({ pitch: 999, at: 2.5 });
        player.update(undefined, 2.3);
        player.finish('song', 2.4);
        expect(heard).toHaveLength(2);
    });
});

describe('the song of the last sale', () => {
    const listInstruments = (part: string, bar = 1, without: string[] = []) =>
        new Set(lastSale.compose(part, bar, without).map(({ instrument }) => instrument));

    it('keeps every note within its bar', () => {
        for (const part of ['overture', 'verse', 'chorus', 'encore'])
            for (let bar = 0; bar < 8; bar++)
                for (const { beat } of lastSale.compose(part, bar, [])) {
                    expect(beat).toBeGreaterThanOrEqual(0);
                    expect(beat).toBeLessThan(4);
                }
    });

    it('gets thinner with every loudspeaker that breaks, but never silent', () => {
        expect(listInstruments('chorus')).toContain('lead');
        expect(listInstruments('chorus', 1, ['middle'])).not.toContain('lead');
        expect(listInstruments('chorus', 1, ['left'])).not.toContain('bell');
        expect(listInstruments('chorus', 1, ['right'])).not.toContain('bass');
        expect(listInstruments('chorus', 1, ['left', 'middle', 'right']).size).toBeGreaterThan(0);
    });

    it('is silent for the first bar of the encore', () => {
        expect(lastSale.compose('encore', 0, [])).toEqual([]);
        expect(lastSale.compose('encore', 1, []).length).toBeGreaterThan(0);
    });
});
