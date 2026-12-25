/** How long loops take to come, to go and to change, about, in seconds. */
const FADE_SECONDS = 1.2;
/** After this many times that long, nothing is left of one that goes. */
const GONE = 5;

interface Loop {
    gain: GainNode;
    /** Undefined until its file is loaded. */
    source?: AudioBufferSourceNode;
}

/** Plays loops into `out`, each as loud as it is told. A file is loaded when it is first wanted. */
export function createLoopPlayer(
    context: AudioContext,
    out: AudioNode,
    load: (sound: string) => Promise<AudioBuffer | undefined>,
) {
    const loops = new Map<string, Loop>();
    const files = new Map<string, Promise<AudioBuffer | undefined>>();
    const fade = ({ gain }: GainNode, wanted: number) =>
        gain.setTargetAtTime(wanted, context.currentTime, FADE_SECONDS / 3);

    const begin = async (sound: string, loop: Loop) => {
        const file = files.get(sound) ?? load(sound);
        files.set(sound, file);
        const buffer = await file;
        // It may have gone meanwhile.
        if (!buffer || loops.get(sound) !== loop) return;
        loop.source = new AudioBufferSourceNode(context, { buffer, loop: true });
        loop.source.connect(loop.gain);
        // Anywhere, so that a place doesn't begin the same way every time.
        loop.source.start(0, Math.random() * buffer.duration);
    };

    return {
        /** What is heard from now on. Whatever isn't among them fades out and ends. */
        set(wanted: ReadonlyMap<string, number>): void {
            for (const [sound, loudness] of wanted) {
                let loop = loops.get(sound);
                if (!loop && loudness === 0) continue;
                if (!loop) {
                    loop = { gain: new GainNode(context, { gain: 0 }) };
                    loop.gain.connect(out);
                    loops.set(sound, loop);
                    void begin(sound, loop);
                }
                fade(loop.gain, loudness);
            }
            for (const [sound, { gain, source }] of loops) {
                if (wanted.has(sound)) continue;
                loops.delete(sound);
                fade(gain, 0);
                if (!source) {
                    gain.disconnect();
                    continue;
                }
                source.addEventListener('ended', () => gain.disconnect());
                source.stop(context.currentTime + (GONE * FADE_SECONDS) / 3);
            }
        },
    };
}
