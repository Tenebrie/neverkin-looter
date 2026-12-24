import type { SkillSlot } from '../sim/world.ts';
import {
    INTERACT,
    INVENTORY,
    ITEM_NAMES,
    PEEK_ITEM_NAMES,
    RECALL,
    REPORT,
    SKILLS,
    SLOTS,
    SOUND_VOTES,
    TURN,
} from './bindings.ts';
import { create } from './elements.ts';

const labelOf = (wanted: SkillSlot) => SLOTS.find(({ slot }) => slot === wanted)?.label ?? '';

/** What a new player has to know. The skills have tooltips. */
const CONTROLS: readonly (readonly [keys: readonly string[], use: string])[] = [
    [['W', 'A', 'S', 'D'], 'Move'],
    [['Mouse'], 'Aim'],
    [([0, 'secondary', 1, 2, 3] as const).map(labelOf), 'Skills'],
    [[labelOf('dodge')], 'Dodge'],
    [[INTERACT.label], 'Use, pick up'],
    [INVENTORY.map(({ label }) => label), 'Inventory'],
    [[SKILLS.label], 'Choose skills'],
    [[...TURN.map(({ label }) => label), 'Wheel'], 'Turn the item you hold'],
    [[ITEM_NAMES.label], 'Show or hide item names'],
    [[PEEK_ITEM_NAMES.label], 'Show them while held'],
    [[RECALL.label], 'Town portal'],
    [['Esc'], 'Menu'],
    [[SOUND_VOTES.label], 'Vote on the last sounds'],
    [[REPORT.label], 'Report a problem'],
];

/** Lists the keys and what they do. */
export function createControlsList(host: HTMLElement): HTMLElement {
    const controls = create('controls', host);
    for (const [keys, use] of CONTROLS) {
        const control = create('control', controls);
        for (const key of keys) {
            const cap = document.createElement('kbd');
            cap.textContent = key;
            control.append(cap);
        }
        control.append(use);
    }
    create('tip', controls, 'Point at a skill at the bottom of the screen to read what it does.');
    return controls;
}
