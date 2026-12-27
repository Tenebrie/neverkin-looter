import type { Instrument, Note } from './songs/song.ts';

// Simple instruments made of waves and noise, for songs that are written down.

const toFrequency = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

interface Tone {
    /** Several waves at once sound wider, each this many cents beside the note. */
    waves: readonly { type: OscillatorType; beside: number; octave?: number }[];
    gain: number;
    /** Seconds until it is at its loudest, and until it is gone after it was let go. */
    attack: number;
    release: number;
    /** Whether it fades from its start on, like something that was struck, or is held. */
    isStruck: boolean;
    /** Everything above is dampened, in Hz. */
    dampedFrom: number;
}

const TONES: Readonly<Record<Exclude<Instrument, 'kick' | 'hat' | 'clap'>, Tone>> = {
    pad: {
        waves: [
            { type: 'sawtooth', beside: -9 },
            { type: 'sawtooth', beside: 8 },
        ],
        ...{ gain: 0.1, attack: 0.25, release: 0.7, isStruck: false, dampedFrom: 1100 },
    },
    bass: {
        waves: [
            { type: 'triangle', beside: 0 },
            { type: 'square', beside: 4 },
        ],
        ...{ gain: 0.34, attack: 0.006, release: 0.08, isStruck: false, dampedFrom: 520 },
    },
    keys: {
        waves: [
            { type: 'triangle', beside: 0 },
            { type: 'sine', beside: 3, octave: 1 },
        ],
        ...{ gain: 0.26, attack: 0.004, release: 0.35, isStruck: true, dampedFrom: 3200 },
    },
    bell: {
        waves: [
            { type: 'sine', beside: 0 },
            { type: 'sine', beside: 6, octave: 2 },
        ],
        ...{ gain: 0.22, attack: 0.002, release: 0.9, isStruck: true, dampedFrom: 7000 },
    },
    lead: {
        waves: [
            { type: 'sawtooth', beside: -5 },
            { type: 'square', beside: 5 },
        ],
        ...{ gain: 0.2, attack: 0.03, release: 0.25, isStruck: false, dampedFrom: 2400 },
    },
};

/** Goes into `out`, which has to belong to a real context. */
export function createSynthesiser(out: AudioNode) {
    const { context } = out;
    const noise = new AudioBuffer({ length: context.sampleRate, sampleRate: context.sampleRate });
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

    const playTone = (tone: Tone, pitch: number, loud: number, at: number, seconds: number) => {
        const gain = new GainNode(context, { gain: 0 });
        const damper = new BiquadFilterNode(context, {
            ...{ type: 'lowpass', frequency: tone.dampedFrom },
        });
        damper.connect(gain).connect(out);
        const full = (tone.gain * loud) / tone.waves.length;
        const letGo = tone.isStruck ? at + tone.attack : at + Math.max(tone.attack, seconds);
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(full, at + tone.attack);
        gain.gain.setValueAtTime(full, letGo);
        gain.gain.setTargetAtTime(0, letGo, tone.release / 3);
        for (const { type, beside, octave = 0 } of tone.waves) {
            const wave = new OscillatorNode(context, {
                ...{ type, detune: beside, frequency: toFrequency(pitch + octave * 12) },
            });
            wave.connect(damper);
            wave.start(at);
            wave.stop(letGo + tone.release * 2);
        }
    };
    const playNoise = (loud: number, at: number, seconds: number, from: number, to: number) => {
        const source = new AudioBufferSourceNode(context, { buffer: noise });
        const lows = new BiquadFilterNode(context, { type: 'highpass', frequency: from });
        const highs = new BiquadFilterNode(context, { type: 'lowpass', frequency: to });
        const gain = new GainNode(context, { gain: 0 });
        gain.gain.setValueAtTime(loud, at);
        gain.gain.setTargetAtTime(0, at, seconds / 3);
        source.connect(lows).connect(highs).connect(gain).connect(out);
        source.start(at, Math.random() * 0.5, seconds * 2);
    };
    const playKick = (loud: number, at: number) => {
        const wave = new OscillatorNode(context, { frequency: 140 });
        const gain = new GainNode(context, { gain: 0 });
        wave.frequency.setValueAtTime(140, at);
        wave.frequency.exponentialRampToValueAtTime(46, at + 0.11);
        gain.gain.setValueAtTime(0.6 * loud, at);
        gain.gain.setTargetAtTime(0, at + 0.03, 0.07);
        wave.connect(gain).connect(out);
        wave.start(at);
        wave.stop(at + 0.5);
    };

    return {
        /** `at` is by the time of the context. */
        play({ instrument, pitch = 60, loud }: Note, at: number, seconds: number): void {
            if (instrument === 'kick') playKick(loud, at);
            else if (instrument === 'hat') playNoise(0.16 * loud, at, 0.05, 7000, 16000);
            else if (instrument === 'clap')
                // Hands never meet all at once.
                for (const later of [0, 0.011, 0.023])
                    playNoise(0.3 * loud, at + later, later > 0.02 ? 0.14 : 0.02, 900, 5000);
            else playTone(TONES[instrument], pitch, loud, at, seconds);
        },
    };
}
