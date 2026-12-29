import type { ListedCharacter, NewCharacter } from '../net/protocol.ts';
import type { Content } from '../sim/content.ts';
import { GENDERS } from '../sim/world.ts';
import type { Option } from './characterChoice.ts';
import {
    askToDelete,
    describeCharacter,
    findNameProblem,
    listBodies,
    listClasses,
    listClassSkills,
    listGenders,
    REFUSALS,
    toNewCharacter,
} from './characterChoice.ts';
import { createControlsList } from './controlsList.ts';
import { create, createIcon, css, markAsPrivate } from './elements.ts';
import type { Figure } from './characterStage.ts';
import type { SurfacePainter } from './paint/surfacePainter.ts';
import { createSurfacePainter } from './paint/surfacePainter.ts';
import type { CharacterChoice } from './session.ts';

export interface CharacterScreen {
    /**
     * Shows what there is to choose from, or hides the screen without it. Cheap to call every frame.
     * What was typed stays, whatever changes in the list.
     */
    show(choice: CharacterChoice | undefined, saveProblem: string | undefined): void;
    /** Paints what is due. Call every frame. */
    paint(time: number): void;
    /** Whoever the player looks at, while the screen shows. */
    readonly figure: Figure | undefined;
    /** How far the player has turned them, in radians. */
    readonly turn: number;
    /** Forgets what was typed, once it is used. The list then starts from the one who is `played`. */
    clear(played: string | undefined): void;
}

/** How far a drag by one pixel turns whoever is shown, in radians. */
const TURN_PER_PIXEL = 0.01;
/** Of whatever isn't about a class. */
const PLAIN = '#8f88b4';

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
    const addText = (tag: 'h1' | 'h2' | 'legend', text: string, parent: HTMLElement) => {
        const heading = document.createElement(tag);
        heading.textContent = text;
        heading.dataset.calm = '';
        parent.append(heading);
        return heading;
    };
    const addCalm = (className: string, parent: HTMLElement) => {
        const element = create(className, parent);
        element.dataset.calm = '';
        return element;
    };
    const addPanel = (parent: HTMLElement, side: 'left' | 'right' | '') => {
        const panel = create(`panel ${side}`.trim(), parent);
        panel.dataset.paint = side;
        return panel;
    };
    const classes = listClasses(content);
    const colorOf = (kind: string) => {
        const color = classes.find(({ value }) => value === kind)?.color;
        return color === undefined ? PLAIN : css(color);
    };
    const problems = create('problems', screen);
    const problem = create('problem', problems);
    problem.setAttribute('role', 'alert');

    const existing = create('existing', screen);
    const people = addPanel(existing, 'left');
    addText('h1', 'Welcome back', people);
    const list = document.createElement('ul');
    list.dataset.scrolls = '';
    people.append(list);
    const another = document.createElement('button');
    another.type = 'button';
    another.className = 'another';
    another.textContent = 'New character';
    another.dataset.spot = 'swipe';
    another.style.setProperty('--hue', PLAIN);
    people.append(another);
    const full = addCalm('about', people);
    const chosenPlate = addPanel(existing, '');
    chosenPlate.classList.add('plate');
    const chosenName = addText('h1', '', chosenPlate);
    create('line', chosenPlate).dataset.spot = 'rule';
    const join = document.createElement('button');
    join.type = 'button';
    join.className = 'join';
    join.textContent = 'Step into town';
    Object.assign(join.dataset, { spot: 'swipe', strength: '0.6' });
    chosenPlate.append(join);

    const creator = document.createElement('form');
    creator.className = 'creator';
    // The browser's own bubbles would say it in another way.
    creator.noValidate = true;
    // What is wrong is over both parts.
    screen.append(creator, problems);
    const who = addPanel(creator, 'left');
    addText('h1', 'Who are you?', who);
    const kind = createChoice(who, 'Class', 'class', (value) => colorOf(value));
    const aboutClass = addCalm('about', who);
    const skills = addCalm('skills', who);
    const looks = addPanel(creator, 'right');
    const body = createChoice(looks, 'Body', 'body', () => colorOf(kind.value));
    const aboutBody = addCalm('about', looks);
    const gender = createChoice(looks, 'Gender', 'gender', () => colorOf(kind.value));
    const aboutGender = addCalm('about', looks);
    // Players who have been here know them, and the menu has them too.
    const firstTime = create('first-time', looks);
    addText('h2', 'Controls', firstTime);
    createControlsList(firstTime).dataset.calm = '';

    const plate = addPanel(creator, '');
    plate.classList.add('plate');
    const name = document.createElement('input');
    name.type = 'text';
    markAsPrivate(name);
    name.spellcheck = false;
    name.placeholder = 'Name';
    name.setAttribute('aria-label', 'Name');
    name.dataset.calm = '';
    plate.append(name);
    create('line', plate).dataset.spot = 'rule';
    const missing = create('missing', plate);
    missing.setAttribute('role', 'alert');
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.textContent = 'Step into town';
    Object.assign(submit.dataset, { spot: 'swipe', strength: '0.6' });
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'back';
    back.textContent = 'Back';
    Object.assign(back.dataset, { spot: 'swipe' });
    back.style.setProperty('--hue', PLAIN);
    const buttons = create('buttons', plate);
    buttons.append(back, submit);

    const describe = (options: readonly Option[], chosen: string) =>
        options.find(({ value }) => value === chosen)?.description ?? '';
    /** Until players choose a body, each class shows in its own first one, which it was made for. */
    let hasChosenBody = false;
    const update = () => {
        const bodies = listBodies(content, kind.value);
        body.setOptions(bodies);
        if (!hasChosenBody) body.choose(content.classes?.[kind.value]?.bodies[0] ?? body.value);
        for (const choice of [body, gender]) choice.recolor();
        creator.style.setProperty('--hue', colorOf(kind.value));
        aboutClass.textContent = describe(classes, kind.value);
        aboutBody.textContent = describe(bodies, body.value);
        aboutGender.textContent =
            listGenders().find(({ value }) => value === gender.value)?.name ?? '';
        skills.replaceChildren();
        for (const { name: called, icon } of listClassSkills(content, kind.value)) {
            const skill = create('skill', skills);
            if (icon !== undefined) skill.append(createIcon(icon));
            skill.append(called);
        }
    };
    kind.setOptions(classes);
    gender.setOptions(listGenders());
    update();
    creator.addEventListener('change', ({ target }) => {
        if (target instanceof HTMLInputElement && target.name === 'body') hasChosenBody = true;
        update();
    });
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

    /** Whether the player creates one, rather than choosing from those they have. */
    let isCreating = false;
    /** The one chosen in the list, who is shown. */
    let lookedAt: string | undefined;
    let turn = 0;
    const lookAt = (id: string | undefined) => {
        if (id !== lookedAt) turn = 0;
        lookedAt = id;
        for (const entry of list.querySelectorAll('li'))
            entry.toggleAttribute('data-held', entry.dataset.character === id);
        const seen = shown?.list.find((one) => one.id === id);
        for (const entry of list.querySelectorAll('li .play'))
            entry.setAttribute('aria-pressed', `${entry.closest('li')?.dataset.character === id}`);
        chosenName.textContent = seen ? describeCharacter(content, seen).name : '';
        join.disabled = !seen || seen.isPlayed === true;
        existing.style.setProperty('--hue', seen ? colorOf(seen.class) : PLAIN);
    };
    join.addEventListener('click', () => {
        if (lookedAt !== undefined) onPlay(lookedAt);
    });
    const showPart = () => {
        existing.hidden = isCreating;
        creator.hidden = !isCreating;
    };
    const startCreating = (isStarting: boolean) => {
        isCreating = isStarting || (shown?.list.length ?? 0) === 0;
        turn = 0;
        showPart();
        if (isCreating) name.focus();
        else focusButton(another);
    };
    /** Focuses this, or something else in the list if it can't be used, so that keys always work. */
    const focusButton = (wanted: HTMLButtonElement | undefined) => {
        const buttons = [...existing.querySelectorAll('button')];
        const usable = wanted?.disabled === false ? wanted : buttons.find((one) => !one.disabled);
        usable?.focus();
    };
    // Held down, a key repeats, and would also press what comes up after what it was meant for.
    screen.addEventListener('keydown', (event) => {
        if (event.repeat && event.key === 'Enter') event.preventDefault();
    });
    another.addEventListener('click', () => startCreating(true));
    back.addEventListener('click', () => startCreating(false));

    // Dragging anywhere but on a panel turns whoever is being created.
    screen.addEventListener('pointerdown', (event) => {
        const { target, button, pointerId } = event;
        const isOnPanel = target instanceof Element && target.closest('.panel') !== null;
        if (button === 0 && isCreating && !isOnPanel) screen.setPointerCapture(pointerId);
    });
    screen.addEventListener('pointermove', ({ pointerId, movementX }) => {
        // To the right is against the angle, which grows from there towards the camera.
        if (isCreating && screen.hasPointerCapture(pointerId)) turn -= movementX * TURN_PER_PIXEL;
    });

    let shown: CharacterChoice | undefined;
    /** The character that the question is about, if it asks whether to delete one. */
    let asked: string | undefined;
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
        entry.dataset.spot = 'swipe';
        entry.style.setProperty('--hue', colorOf(character.class));
        if (id === asked) {
            const question = askToDelete(content, character);
            entry.setAttribute('role', 'alertdialog');
            entry.setAttribute('aria-label', question);
            create('question', entry, question);
            addButton(entry, 'confirm', 'Delete', () => {
                ask(undefined);
                onDelete(id);
            });
            // Where the button was that asks, so that clicking twice deletes nothing.
            addButton(entry, 'keep', 'Keep', () => ask(undefined));
            return entry;
        }
        const play = addButton(entry, 'play', '', () => lookAt(id));
        play.addEventListener('dblclick', () => onPlay(id));
        const icon = classes.find(({ value }) => value === character.class)?.icon;
        if (icon !== undefined) play.append(createIcon(icon));
        addCalm('name', play).textContent = called;
        addCalm('note', play).textContent = note;
        const remove = addButton(entry, 'delete', 'Delete', () => {
            lookAt(id);
            ask(id);
        });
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
        // Composing a name, as in Japanese, has a use of its own for it.
        if (event.code !== 'Escape' || event.isComposing || shown === undefined) return;
        if (asked !== undefined) ask(undefined);
        else if (isCreating) startCreating(false);
    });

    const showList = ({ list: characters, canCreate, refused }: CharacterChoice) => {
        problem.textContent = refused ? REFUSALS[refused] : '';
        if (characters.length === 0) isCreating = true;
        back.hidden = characters.length === 0;
        firstTime.hidden = characters.length > 0;
        const before = document.activeElement;
        submit.disabled = another.disabled = !canCreate;
        full.textContent = canCreate ? '' : REFUSALS.tooMany;
        if (!canCreate) missing.textContent = REFUSALS.tooMany;
        else if (missing.textContent === REFUSALS.tooMany) missing.textContent = '';
        showPart();
        // It isn't asked again if the character comes back to the list.
        if (!characters.some(({ id, isPlayed }) => id === asked && !isPlayed)) asked = undefined;
        const focused = list.contains(document.activeElement)
            ? document.activeElement?.closest('li')
            : undefined;
        const at = focused ? [...list.children].indexOf(focused) : -1;
        drawEntries(characters);
        // Whoever had the focus is gone, so it goes to whoever took their place.
        if (at >= 0 && !list.contains(document.activeElement)) {
            const next = characters[Math.min(at, characters.length - 1)];
            if (isCreating) name.focus();
            else focusButton(next && findButton(next.id, 'delete'));
        }
        // What is switched off loses the focus.
        if (!canCreate && before === another) focusButton(undefined);
        if (!canCreate && before === submit) name.focus();
        const isThere = characters.some(({ id }) => id === lookedAt);
        const first = characters.find(({ isPlayed }) => !isPlayed) ?? characters[0];
        lookAt(isThere ? lookedAt : first?.id);
    };

    const notSaved = create('problem', problems);
    /** Made when it is first needed, as many never see this screen. */
    let painter: SurfacePainter | undefined;
    return {
        get figure() {
            if (!shown) return undefined;
            if (isCreating) {
                const chosen = { class: kind.value, body: body.value };
                const chosenGender = GENDERS.find((one) => one === gender.value);
                return { isNew: true, ...chosen, ...(chosenGender && { gender: chosenGender }) };
            }
            const seen = shown.list.find(({ id }) => id === lookedAt);
            if (!seen) return undefined;
            const { class: ofClass, body: ofBody, gender: ofGender, worn } = seen;
            return {
                ...{ isNew: false, class: ofClass, worn },
                ...(ofBody !== undefined && { body: ofBody }),
                ...(ofGender && { gender: ofGender }),
            };
        },
        get turn() {
            return turn;
        },
        paint(time) {
            if (!shown) return;
            painter ??= createSurfacePainter(screen);
            painter.paint(time);
        },
        show(choice, saveProblem) {
            const text = saveProblem ?? '';
            if (notSaved.textContent !== text) notSaved.textContent = text;
            if (choice === shown) return;
            const wasHidden = shown === undefined;
            shown = choice;
            screen.hidden = choice === undefined;
            document.body.toggleAttribute('data-choosing', choice !== undefined);
            if (!choice) {
                asked = undefined;
                return;
            }
            showList(choice);
            if (wasHidden) (isCreating ? name : join).focus();
        },
        clear(played) {
            lookedAt = played ?? lookedAt;
            name.value = '';
            missing.textContent = '';
            isCreating = false;
            turn = 0;
        },
    };
}

/** Choices of which one is always made, if there are any. All of them can be seen at once. */
function createChoice(
    parent: HTMLElement,
    title: string,
    name: string,
    /** Of an option. */
    colorOf: (value: string) => string,
) {
    const group = document.createElement('fieldset');
    group.className = `choice ${name}`;
    const legend = document.createElement('legend');
    legend.textContent = title;
    legend.dataset.calm = '';
    const row = document.createElement('div');
    row.className = 'options';
    group.append(legend, row);
    parent.append(group);
    const getButtons = () => [...group.querySelectorAll('input')];
    const getValue = () => getButtons().find(({ checked }) => checked)?.value ?? '';
    const recolor = () => {
        for (const button of getButtons())
            button.parentElement?.style.setProperty('--hue', colorOf(button.value));
    };
    return {
        get value() {
            return getValue();
        },
        /** Colours the options again, after what `colorOf` goes by has changed. */
        recolor,
        /** Nothing if there is no such option. */
        choose(value: string): void {
            const button = getButtons().find((one) => one.value === value);
            if (button) button.checked = true;
        },
        /** Keeps what was chosen if that is still there, and chooses the first one otherwise. */
        setOptions(options: readonly Option[]): void {
            const values = options.map(({ value }) => value);
            const before = getButtons().map(({ value }) => value);
            if (values.join() === before.join()) return;
            const last = getValue();
            const chosen = values.includes(last) ? last : values[0];
            row.replaceChildren(
                ...options.map(({ value, name: called, icon }) => {
                    const option = document.createElement('label');
                    option.dataset.spot = 'swipe';
                    option.title = called;
                    const button = document.createElement('input');
                    Object.assign(button, { type: 'radio', name, value });
                    button.checked = value === chosen;
                    option.append(button);
                    if (icon !== undefined) option.append(createIcon(icon));
                    create('called', option, called);
                    return option;
                }),
            );
            recolor();
        },
    };
}
