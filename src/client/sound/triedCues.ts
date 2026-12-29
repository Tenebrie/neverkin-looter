import type { SoundChange } from '../../net/soundChanges.ts';
import { toSoundChange } from '../../net/soundChanges.ts';
import type { CueDef } from './cues.ts';

/** Where the browser keeps the draft of the sound workshop. */
export const SOUND_DRAFT = 'entailorment-sounds';

/** What the draft adjusts. Nothing for one that can't be read. */
function readSettings(text: string | null): Extract<SoundChange, { type: 'setting' }>[] {
    try {
        const entries: unknown = JSON.parse(text ?? '[]');
        if (!Array.isArray(entries)) return [];
        return entries.flatMap((entry: { change?: unknown } | null) => {
            const change = toSoundChange(entry?.change);
            return change?.type === 'setting' ? [change] : [];
        });
    } catch {
        return [];
    }
}

/**
 * The cues of the game with what the sliders of the sound workshop say, so that they are heard in a real fight at once. The
 * same object all the time, whose cues are replaced with each `update`.
 */
export function createTriedCues<Name extends string>(
    base: Readonly<Record<Name, CueDef<Name>>>,
    storage: Pick<Storage, 'getItem'>,
) {
    const cues: Record<string, CueDef<Name>> = { ...base };
    const update = () => {
        Object.assign(cues, base);
        for (const { cue, setting, to } of readSettings(storage.getItem(SOUND_DRAFT))) {
            const def = cues[cue];
            if (def) cues[cue] = { ...def, [setting]: to };
        }
    };
    update();
    return { cues: cues as Readonly<Record<Name, CueDef<Name>>>, update };
}
