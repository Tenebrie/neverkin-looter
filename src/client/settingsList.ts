import { create } from './elements.ts';
import type { FrameRate } from './frameRate.ts';
import { FRAME_RATES } from './frameRate.ts';
import type { HealthEdgeSetting } from './healthEdge.ts';
import type { OwnVolume, VolumeControl } from './sound/pageMixer.ts';

const VOLUME_NAMES: Readonly<Record<OwnVolume, string>> = {
    all: 'Volume',
    effects: 'Effects',
    ambience: 'Surroundings',
};

export interface SettingsOptions {
    /** `playSample` lets the player hear how loud it is now. */
    getSound: () => VolumeControl & { playSample: () => void };
    frameRate: FrameRate;
    healthEdge: HealthEdgeSetting;
}

/** A setting that goes from 0 to `most`. */
interface Slider {
    name: string;
    most: number;
    step: number;
    read: () => number;
    write: (value: number) => void;
    /** What it says at a value. */
    describe: (value: number) => string;
    /** Called once it is let go. */
    onChosen?: () => void;
}

/** What players choose for this browser. Call `refresh` when it is shown, as the terminal can change it too. */
export function createSettingsList(
    host: HTMLElement,
    { getSound, frameRate, healthEdge }: SettingsOptions,
): { refresh(): void } {
    const settings = create('settings', host);
    /** Returns what shows its value again. */
    const addSlider = ({ name, most, step, read, write, describe, onChosen }: Slider) => {
        // All of it can be dragged. The painted stroke is as long as the value is high.
        const row = document.createElement('label');
        row.className = 'slider';
        settings.append(row);
        // Of its own, as the row would light up as a whole while the pointer is on it.
        const track = create('track', row);
        Object.assign(track.dataset, { spot: 'swipe', strength: '0.06' });
        const stroke = create('stroke', row);
        Object.assign(stroke.dataset, { spot: 'swipe', strength: '0.75' });
        create('name', row, name);
        const value = create('value', row);
        const input = document.createElement('input');
        Object.assign(input, { type: 'range', min: '0', max: `${most}`, step: `${step}` });
        row.append(input);
        const show = () => {
            const now = Number(input.value);
            value.textContent = input.ariaValueText = describe(now);
            stroke.style.width = `${(now / most) * 100}%`;
        };
        input.addEventListener('input', () => {
            write(Number(input.value));
            show();
        });
        input.addEventListener('change', () => onChosen?.());
        return () => {
            input.value = `${read()}`;
            show();
        };
    };
    const volumes = (Object.entries(VOLUME_NAMES) as [OwnVolume, string][]).map(([part, name]) =>
        addSlider({
            ...{ name, most: 100, step: 5, describe: String },
            read: () => getSound().getVolume(part),
            write: (percent) => getSound().setVolume(part, percent),
            // What a place sounds like is heard all the time.
            onChosen: () => {
                if (part !== 'ambience') getSound().playSample();
            },
        }),
    );
    const frames = addSlider({
        ...{ name: 'Frame rate', most: FRAME_RATES.length - 1, step: 1 },
        read: () => FRAME_RATES.findIndex((rate) => rate === frameRate.limit),
        write: (index) => (frameRate.limit = FRAME_RATES[index] ?? Infinity),
        describe: (index) => {
            const rate = FRAME_RATES[index] ?? Infinity;
            return rate === Infinity ? 'Unlimited' : `${rate}`;
        },
    });
    const edge = addSlider({
        ...{ name: 'Low health glow', most: 100, step: 5 },
        read: () => healthEdge.strength,
        write: (percent) => (healthEdge.strength = percent),
        describe: (percent) => (percent === 0 ? 'Off' : `${percent}`),
    });
    return {
        refresh() {
            for (const refresh of [...volumes, frames, edge]) refresh();
        },
    };
}
