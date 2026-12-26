import { CELLS, findCell, findStrikeCue, getCellName } from '../client/sound/strikeCells.ts';
import { VERDICT_CHOICES } from '../client/sound/soundVotes.ts';
import { MAX_SOUND_COMMENT } from '../net/protocol.ts';
import {
    describeSetting,
    getSettingTitle,
    SETTING_NAMES,
    SOUND_SETTINGS,
} from '../net/soundChanges.ts';
import type { SoundSetting } from '../net/soundChanges.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import type { Library } from './libraryState.ts';
import { getCueTitle } from './libraryState.ts';
import { planSituation, SITUATIONS } from './situations.ts';
import type { Situation } from './situations.ts';
import { canLoseSound, createSetting, createUses, findCue, listUses } from './soundDraft.ts';

const SITUATION_TEXTS: Readonly<Record<Situation, string>> = {
    once: 'Once',
    miss: 'A miss',
    combo: 'Combo of three',
    flurry: 'Flurry',
    crowd: 'Crowd of eight',
    critical: 'Critical',
};

/** The sliders of the chosen cue. They stay the same elements, so that one can be dragged while it is heard. */
function createSettings(library: Library): Part {
    const set = (setting: SoundSetting, to: number) => {
        const change = createSetting(library.base, library.chosen, setting, to);
        if (change) library.draft.set(change);
    };
    const rows = SETTING_NAMES.map((setting) => {
        const { least, most, step } = SOUND_SETTINGS[setting];
        const slider = make('input', {
            ...{ type: 'range', min: `${least}`, max: `${most}`, step: `${step}` },
            ariaLabel: getSettingTitle(setting),
            oninput: () => set(setting, slider.valueAsNumber),
            // The next time it is moved is another step to take back.
            onchange: () => library.draft.settle(),
        });
        const now = make('span', { className: 'now' });
        const before = make('button', {
            ...{ type: 'button', className: 'quiet' },
            onclick: () => {
                const value = findCue(library.base, library.chosen)?.[setting];
                if (value !== undefined) set(setting, value);
            },
        });
        const label = make('span', { className: 'caption' }, getSettingTitle(setting));
        const element = make('div', { className: 'setting' }, label, slider, now, before);
        return { setting, element, slider, now, before };
    });
    return {
        element: make('div', { className: 'settings' }, ...rows.map(({ element }) => element)),
        refresh() {
            const { base, cues, chosen } = library;
            const isEmpty = (cues[chosen]?.candidates.length ?? 0) === 0;
            for (const { setting, slider, now, before } of rows) {
                const value = findCue(cues, chosen)?.[setting] ?? 0;
                const first = findCue(base, chosen)?.[setting] ?? 0;
                slider.disabled = isEmpty;
                if (slider.valueAsNumber !== value) slider.value = `${value}`;
                now.textContent = describeSetting(setting, value);
                before.textContent = `was ${describeSetting(setting, first)}`;
                before.ariaLabel = `Undo ${getSettingTitle(setting)}`;
                before.style.visibility = value === first ? 'hidden' : '';
            }
        },
    };
}

/** What is chosen: when it is heard, how loud, and which sounds it has. */
export function createCueDetail(library: Library): Part {
    const element = make('section', { className: 'cue-detail' });
    const [heading, plays, list] = [make('div'), make('div'), make('div')];
    const settings = createSettings(library);
    element.append(heading, plays, settings.element, list);

    /** Uses a sound for this cue as well, or no longer. */
    const use = (sound: string, to: readonly string[]) => {
        library.draft.settle();
        library.draft.set(createUses(library.base, sound, to));
        library.draft.settle();
    };

    /** A list that does something with what is chosen from it, and then is as before. */
    const makeMenu = (
        text: string,
        label: string,
        options: readonly { value: string; text: string }[],
        onChoose: (value: string) => void,
        isDisabled = false,
    ) => {
        const menu = make(
            'select',
            { ariaLabel: label, disabled: isDisabled, dataset: { key: label } },
            make('option', { value: '' }, text),
            ...options.map(({ value, text }) => make('option', { value }, text)),
        );
        menu.onchange = () => {
            if (menu.value !== '') onChoose(menu.value);
        };
        return menu;
    };

    const makeCandidate = (sound: string) => {
        const { cues, chosen } = library;
        const { verdict, comment } = library.getOpinion(sound);
        const uses = listUses(cues, sound);
        const others = uses.filter((cue) => cue !== chosen);
        const canGo = canLoseSound(cues, chosen);
        const targets = [...new Set([...CELLS.map(getCellName), ...Object.keys(cues)])]
            .filter((cue) => !uses.includes(cue))
            .map((cue) => ({ value: cue, text: getCueTitle(cue) }));
        const why = make('input', {
            ...{ type: 'text', value: comment, maxLength: MAX_SOUND_COMMENT },
            ...{ placeholder: 'Why? (if you like)', ariaLabel: `Why, about ${sound}` },
            dataset: { key: `why ${sound}` },
            // Draws nothing, as leaving the field may be for a button.
            onblur: () => library.comment(sound, why.value),
            onkeydown: ({ key }) => {
                if (key === 'Enter') why.blur();
            },
        });
        const notes = [
            ...(library.isThere(sound) ? [] : ['no file']),
            ...(others.length > 0 ? [`also ${others.map(getCueTitle).join(', ')}`] : []),
        ];
        return make(
            'div',
            { className: 'candidate', dataset: { sound, verdict } },
            make(
                'button',
                {
                    ...{ type: 'button', ariaLabel: `Play ${sound}` },
                    dataset: { key: `play ${sound}` },
                    onclick: () => library.playAlone(sound),
                },
                '▶',
            ),
            make(
                'span',
                { className: 'names' },
                make('span', { className: 'name' }, sound),
                make('span', { className: 'about' }, notes.join(' · ')),
            ),
            ...VERDICT_CHOICES.map((choice) =>
                make(
                    'button',
                    {
                        type: 'button',
                        dataset: { key: `${choice.verdict} ${sound}`, verdict: choice.verdict },
                        attributes: { 'aria-pressed': `${verdict === choice.verdict}` },
                        onclick: () => library.vote(sound, choice.verdict),
                    },
                    choice.label,
                ),
            ),
            why,
            makeMenu(
                'Move to…',
                `Move ${sound}`,
                targets,
                (cue) => use(sound, [...others, cue]),
                !canGo,
            ),
            makeMenu('Also for…', `Also use ${sound}`, targets, (cue) =>
                use(sound, [...uses, cue]),
            ),
            make(
                'button',
                {
                    ...{ type: 'button', className: 'quiet', disabled: !canGo },
                    dataset: { key: `drop ${sound}` },
                    ariaLabel: `Take ${sound} out of here`,
                    title: canGo ? '' : 'It is the last one here, and this may never be silent',
                    onclick: () => use(sound, others),
                },
                'Take out',
            ),
        );
    };

    const makeAdder = () => {
        const { cues, chosen, sounds } = library;
        const options = sounds
            .filter((sound) => !cues[chosen]?.candidates.includes(sound))
            .map((sound) => ({ sound, uses: listUses(cues, sound) }))
            // What nothing uses yet waits for a place.
            .sort((a, b) => Number(a.uses.length > 0) - Number(b.uses.length > 0))
            .map(({ sound, uses }) => ({
                value: sound,
                text: uses.length > 0 ? sound : `${sound} (not used)`,
            }));
        return makeMenu('Add a sound…', 'Add a sound', options, (sound) =>
            use(sound, [...listUses(cues, sound), chosen]),
        );
    };

    return {
        element,
        refresh() {
            const { cues, chosen } = library;
            const def = findCue(cues, chosen);
            const cell = findCell(chosen);
            const candidates = cues[chosen]?.candidates ?? [];
            const borrows = cell && candidates.length === 0 ? findStrikeCue(cues, cell) : undefined;
            const layers = def?.layers ?? [];
            fill(
                heading,
                make('h1', {}, getCueTitle(chosen)),
                make(
                    'p',
                    { className: 'about' },
                    borrows
                        ? `No sounds of its own, so it plays ${getCueTitle(borrows)}. Add one to adjust it by itself.`
                        : `${chosen} in the code${layers
                              .map(({ cue }) => `, always along with ${getCueTitle(cue)}`)
                              .join('')}`,
                ),
            );
            plays.className = 'choices';
            fill(
                plays,
                ...SITUATIONS.map((situation) =>
                    make(
                        'button',
                        {
                            type: 'button',
                            dataset: { key: situation },
                            disabled: !planSituation(cues, chosen, situation),
                            onclick: () => library.play(situation),
                        },
                        SITUATION_TEXTS[situation],
                    ),
                ),
            );
            settings.refresh();
            list.className = 'candidates';
            fill(list, ...candidates.map(makeCandidate), makeAdder());
        },
    };
}
