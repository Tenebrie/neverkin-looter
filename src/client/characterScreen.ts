import type { ListedCharacter, NewCharacter } from '../net/protocol.ts';
import type { Content } from '../sim/content.ts';
import type { Option } from './characterChoice.ts';
import {
    askToDelete,
    describeCharacter,
    findNameProblem,
    listBodies,
    listClasses,
    listGenders,
    REFUSALS,
    toNewCharacter,
} from './characterChoice.ts';
import { createControlsList } from './controlsList.ts';
import { create } from './elements.ts';
import type { CharacterChoice } from './session.ts';

export interface CharacterScreen {
    /**
     * Shows what there is to choose from, or hides the screen without it. Cheap to call every frame.
     * What was typed stays, whatever changes in the list.
     */
    show(choice: CharacterChoice | undefined, saveProblem: string | undefined): void;
    /** Forgets what was typed, once it is used. */
    clear(): void;
}

/** Within this long, a second click was meant for what the first one was on. */
const DOUBLE_CLICK_MS = 500;

/** The screen on which players choose one of their characters, or create one. */
export function createCharacterScreen(
    host: HTMLElement,
    content: Content,
    {
        onPlay,
        onCreate,
        onDelete,
    }: {
        onPlay: (id: string) => void;
        onCreate: (character: NewCharacter) => void;
        /** After it was asked whether to. */
        onDelete: (id: string) => void;
    },
): CharacterScreen {
    const screen = create('', host);
    screen.id = 'characters';
    screen.hidden = true;
    // It has the keys and the wheel to itself.
    screen.dataset.ui = '';
    const createHeading = (text: string, parent: HTMLElement) => {
        const heading = document.createElement('h2');
        heading.textContent = text;
        parent.append(heading);
    };
    const problem = create('problem', screen);
    problem.setAttribute('role', 'alert');

    const existing = create('existing', screen);
    createHeading('Your characters', existing);
    const list = document.createElement('ul');
    existing.append(list);

    const creator = document.createElement('form');
    creator.className = 'creator';
    // The browser's own bubbles would say it in another way.
    creator.noValidate = true;
    screen.append(creator);
    createHeading('New character', creator);
    const addField = <Control extends HTMLElement>(text: string, control: Control): Control => {
        const label = document.createElement('label');
        const caption = document.createElement('span');
        caption.textContent = text;
        label.append(caption, control);
        creator.append(label);
        return control;
    };
    const name = addField('Name', document.createElement('input'));
    name.type = 'text';
    name.autocomplete = 'off';
    name.spellcheck = false;
    const setOptions = (select: HTMLSelectElement, options: readonly Option[]) => {
        const before = select.value;
        select.replaceChildren(...options.map((option) => new Option(option.name, option.value)));
        if (options.some(({ value }) => value === before)) select.value = before;
    };
    const kind = addField('Class', document.createElement('select'));
    setOptions(kind, listClasses(content));
    const aboutClass = create('about', creator);
    const body = addField('Body', document.createElement('select'));
    const aboutBody = create('about', creator);
    const gender = addField('Gender', document.createElement('select'));
    setOptions(gender, listGenders());
    const missing = create('missing', creator);
    missing.setAttribute('role', 'alert');
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.textContent = 'Create and play';
    creator.append(submit);
    createControlsList(screen);

    const describe = (options: readonly Option[], chosen: string) =>
        options.find(({ value }) => value === chosen)?.description ?? '';
    const update = () => {
        const bodies = listBodies(content, kind.value);
        setOptions(body, bodies);
        aboutClass.textContent = describe(listClasses(content), kind.value);
        aboutBody.textContent = describe(bodies, body.value);
    };
    update();
    kind.addEventListener('change', update);
    body.addEventListener('change', update);
    name.addEventListener('input', () => (missing.textContent = ''));
    creator.addEventListener('submit', (event) => {
        event.preventDefault();
        missing.textContent = findNameProblem(name.value) ?? '';
        const typed = {
            name: name.value,
            class: kind.value,
            body: body.value,
            gender: gender.value,
        };
        const character = toNewCharacter(content, typed);
        if (character) onCreate(character);
        else name.focus();
    });

    let shown: CharacterChoice | undefined;
    /** The character that the question is about, if it asks whether to delete one. */
    let asked: string | undefined;
    /** When a character was last deleted, whose place the next one in the list takes. */
    let deletedAt = -Infinity;
    const addButton = (
        entry: HTMLElement,
        className: string,
        text: string,
        onClick: () => void,
    ) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = className;
        button.textContent = text;
        button.addEventListener('click', onClick);
        entry.append(button);
        return button;
    };
    const createEntry = (character: ListedCharacter): HTMLElement => {
        const { id, isPlayed = false } = character;
        const { name: called, note } = describeCharacter(content, character);
        const entry = document.createElement('li');
        entry.dataset.character = id;
        if (id === asked) {
            const question = askToDelete(content, character);
            entry.setAttribute('role', 'alertdialog');
            entry.setAttribute('aria-label', question);
            create('question', entry, question);
            addButton(entry, 'confirm', 'Delete', () => {
                deletedAt = performance.now();
                ask(undefined);
                onDelete(id);
            });
            // Where the button was that asks, so that clicking twice deletes nothing.
            addButton(entry, 'keep', 'Keep', () => ask(undefined));
            return entry;
        }
        const play = addButton(entry, 'play', '', () => {
            if (performance.now() - deletedAt > DOUBLE_CLICK_MS) onPlay(id);
        });
        create('name', play, called);
        create('note', play, note);
        const remove = addButton(entry, 'delete', 'Delete', () => ask(id));
        play.disabled = remove.disabled = isPlayed;
        return entry;
    };
    /** Draws the characters anew, and leaves the focus on the button it was on, if that is still there. */
    const drawEntries = (characters: readonly ListedCharacter[]) => {
        const focused = list.contains(document.activeElement) ? document.activeElement : null;
        const entry = focused?.closest('li')?.dataset.character;
        list.replaceChildren(...characters.map(createEntry));
        if (focused && entry !== undefined) findButton(entry, focused.className)?.focus();
    };
    const findButton = (id: string, className: string) =>
        [...list.querySelectorAll('button')].find(
            (button) =>
                button.className === className && button.closest('li')?.dataset.character === id,
        );
    /** Asks whether to delete a character, or no longer asks. */
    const ask = (id: string | undefined) => {
        const before = asked;
        asked = id;
        drawEntries(shown?.list ?? []);
        if (id !== undefined) findButton(id, 'keep')?.focus();
        else if (before !== undefined) findButton(before, 'delete')?.focus();
    };
    // Wherever the focus is by then.
    window.addEventListener('keydown', (event) => {
        if (event.code === 'Escape' && asked !== undefined) ask(undefined);
    });

    const showList = ({ list: characters, canCreate, refused }: CharacterChoice) => {
        problem.textContent = refused ? REFUSALS[refused] : '';
        existing.hidden = characters.length === 0;
        submit.disabled = !canCreate;
        if (!canCreate) missing.textContent = REFUSALS.tooMany;
        else if (missing.textContent === REFUSALS.tooMany) missing.textContent = '';
        // It isn't asked again if the character comes back to the list.
        if (!characters.some(({ id, isPlayed }) => id === asked && !isPlayed)) asked = undefined;
        drawEntries(characters);
    };

    const notSaved = create('problem', screen);
    return {
        show(choice, saveProblem) {
            const text = saveProblem ?? '';
            if (notSaved.textContent !== text) notSaved.textContent = text;
            if (choice === shown) return;
            const wasHidden = shown === undefined;
            shown = choice;
            screen.hidden = choice === undefined;
            if (!choice) {
                asked = undefined;
                return;
            }
            showList(choice);
            if (wasHidden && choice.list.length === 0) name.focus();
        },
        clear() {
            name.value = '';
            missing.textContent = '';
        },
    };
}
