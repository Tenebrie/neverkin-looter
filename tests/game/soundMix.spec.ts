import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { expect, test } from '@playwright/test';

const file = new URL('../../src/client/sound/mixGraph.ts', import.meta.url);
/** What the game's sounds go through, for a page of its own. */
const script = stripTypeScriptTypes(readFileSync(file, 'utf8'));

/** Sounds as loud as levelled files, each a burst that dies away. */
interface Burst {
    into: 'front' | 'rest' | 'music';
    at: number;
    /** In dB, on top of what the file has. */
    loudness: number;
    /** Another moment at which everything else is ducked. */
    ducks?: { by: number; seconds: number };
}

test('the mix never clips, and keeps a critical hit above others', async ({ page }) => {
    /** What comes out, in dB: the highest peak, and how loud it is while each burst lasts. */
    const render = (bursts: readonly Burst[]) =>
        page.evaluate(
            async ({ code, bursts }) => {
                const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
                const { createMixGraph } = (await import(
                    url
                )) as typeof import('../../src/client/sound/mixGraph.ts');
                const rate = 48_000;
                const context = new OfflineAudioContext(2, 2 * rate, rate);
                const graph = createMixGraph(context, { all: 1, music: 1 });
                // The same noise every time.
                let seed = 1;
                const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647) * 2 - 1;
                for (const { into, at, loudness, ducks } of bursts) {
                    const buffer = new AudioBuffer({ length: rate * 0.3, sampleRate: rate });
                    const samples = buffer.getChannelData(0);
                    for (let index = 0; index < samples.length; index++)
                        samples[index] = 0.14 * random() * Math.exp(-index / rate / 0.08);
                    const source = new AudioBufferSourceNode(context, { buffer });
                    const gain = new GainNode(context, { gain: 10 ** (loudness / 20) });
                    source.connect(gain).connect(graph[into]);
                    source.start(at);
                    if (ducks) graph.duck(ducks.by, ducks.seconds, at);
                }
                const [left] = [(await context.startRendering()).getChannelData(0)];
                const toDecibels = (value: number) => 20 * Math.log10(value);
                let peak = 0;
                for (const value of left) peak = Math.max(peak, Math.abs(value));
                const measure = (at: number) => {
                    const part = left.slice(at * rate, (at + 0.06) * rate);
                    const sum = part.reduce((total, value) => total + value * value, 0);
                    return toDecibels(Math.sqrt(sum / part.length));
                };
                return { peak: toDecibels(peak), loud: bursts.map(({ at }) => measure(at)) };
            },
            { code: script, bursts },
        );

    // As in the game: our own hits, and a critical one with its thump.
    const hit: Burst = { into: 'rest', at: 0.5, loudness: -8 };
    const critical: Burst = { into: 'front', at: 1.5, loudness: 1 };
    const { loud } = await render([hit, critical]);
    expect((loud[1] ?? 0) - (loud[0] ?? 0)).toBeGreaterThan(5);

    // Far more than there can ever be at once, all in the same moment.
    const crowd = Array.from({ length: 48 }, (_, index): Burst => {
        const into = index % 3 === 0 ? 'music' : index % 3 === 1 ? 'front' : 'rest';
        return { into, at: index < 24 ? 0.5 : 1 + index / 100, loudness: 4 };
    });
    const { peak } = await render(crowd);
    expect(peak).toBeLessThan(-0.5);

    // Music gives way a little, and less than other effects do.
    const ducks = { by: -8, seconds: 0.5 };
    const fall = async (into: 'rest' | 'music') => {
        const burst: Burst = { into, at: 1, loudness: -10 };
        const [free, ducked] = [await render([burst]), await render([{ ...burst, ducks }])];
        return (free.loud[0] ?? 0) - (ducked.loud[0] ?? 0);
    };
    const [rest, music] = [await fall('rest'), await fall('music')];
    expect(music).toBeGreaterThan(1);
    expect(rest).toBeGreaterThan(music + 1);
});
