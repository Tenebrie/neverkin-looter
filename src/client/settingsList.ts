import { create } from './elements.ts';
import type { OwnVolume, VolumeControl } from './sound/pageMixer.ts';

const VOLUME_NAMES: Readonly<Record<OwnVolume, string>> = {
    all: 'Volume',
    effects: 'Effects',
    ambience: 'Surroundings',
};

export interface SettingsOptions {
    /** `playSample` lets the player hear how loud it is now. */
    getSound: () => VolumeControl & { playSample: () => void };
}

/** What players choose for this browser. Call `refresh` when it is shown, as the terminal can change it too. */
export function createSettingsList(host: HTMLElement, { getSound }: SettingsOptions) {
    const settings = create('settings', host);
    const refreshers = (Object.entries(VOLUME_NAMES) as [OwnVolume, string][]).map(
        ([part, name]) => {
            // All of it can be dragged. The painted stroke is as long as it is loud.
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
            Object.assign(input, { type: 'range', min: '0', max: '100', step: '5' });
            row.append(input);
            const show = () => {
                value.textContent = input.value;
                stroke.style.width = `${input.value}%`;
            };
            input.addEventListener('input', () => {
                getSound().setVolume(part, Number(input.value));
                show();
            });
            // Once it is let go. What a place sounds like is heard all the time.
            input.addEventListener('change', () => {
                if (part !== 'ambience') getSound().playSample();
            });
            return () => {
                input.value = `${getSound().getVolume(part)}`;
                show();
            };
        },
    );
    return {
        refresh() {
            for (const refresh of refreshers) refresh();
        },
    };
}
