import { appendKeywordText, getKeywords } from '../client/keywords.ts';
import { splitLines } from '../client/statText.ts';
import type { Change, ImplicitWords, OutfitSubject } from '../net/workshopChanges.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make, makeButton, makeChoices } from '../workshopKit/pageParts.ts';
import { findOutfitById } from './catalogue.ts';
import { getChangeKey } from './draft.ts';
import { createRow, show } from './fieldEditors.ts';
import { listImplicits, readImplicit, USUAL_PIECES } from './implicitWords.ts';
import type { MeasuredOutfit } from './outfitMeasures.ts';
import { listRivals } from './outfitMeasures.ts';
import { formatNeeds, getPieceName, readImplicitPlain } from './outfitParts.ts';
import { linkTo, makeThumbnail } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';

/** How many pieces one can need: all that somebody with two legs wears. */
const PIECES = [1, 2, 3, 4, 5, 6];
const START: ImplicitWords = { pieces: USUAL_PIECES, text: '' };

/** The implicits of one outfit in the game and in the draft, each by the piece that has it, or by null while that is open. */
function createImplicitEdits(workshop: Workshop, about: OutfitSubject) {
    const outfit = findOutfitById(about.id);
    const { kinds = [], name = about.id } = outfit ?? {};
    const readGame = (on: string | null) => (on === null ? null : readImplicit(workshop.base, on));
    const change = (on: string | null, to: ImplicitWords | null): Change => ({
        ...{ type: 'implicit', about, on, from: readGame(on), to },
    });
    const getKey = (on: string | null) => getChangeKey(change(on, null));
    const findChange = (on: string | null) => {
        const found = workshop.draft.find(getKey(on))?.change;
        return found?.type === 'implicit' ? found : undefined;
    };
    /** What it is by the draft, or null for none. */
    const read = (on: string | null): ImplicitWords | null => {
        const found = findChange(on);
        return found ? found.to : readGame(on);
    };
    return {
        ...{ kinds, name, readGame, findChange, read },
        /** Those that the game or the draft has, with those that the draft takes away, and last the one without a piece. */
        list(): (string | null)[] {
            const inGame = outfit ? listImplicits(workshop.base, outfit).map(({ on }) => on) : [];
            const placed = kinds.filter((kind) => inGame.includes(kind) || findChange(kind));
            return [...placed, ...(findChange(null) ? [null] : [])];
        },
        edit(on: string | null, some: Partial<ImplicitWords>) {
            workshop.draft.set(change(on, { ...(read(on) ?? START), ...some }));
        },
        remove(on: string | null) {
            workshop.draft.settle();
            workshop.draft.set(change(on, null));
        },
        revert: (on: string | null) => workshop.draft.remove(getKey(on)),
        /** From one piece to another, or back to none. */
        move(from: string | null, to: string | null) {
            workshop.draft.replaceAll([
                change(from, null),
                change(to, findChange(from)?.to ?? readGame(from) ?? START),
            ]);
        },
    };
}
type ImplicitEdits = ReturnType<typeof createImplicitEdits>;

/** One implicit as players read it, and below it the fields to propose or reword it. */
function createImplicitCard(
    workshop: Workshop,
    edits: ImplicitEdits,
    on: string | null,
    { about, measure, onMove }: CardOptions,
): Part {
    const nameOf = (kind: string) => getPieceName(workshop.drafted.content, about.id, kind);
    const choose = (some: Partial<ImplicitWords>) => {
        workshop.draft.settle();
        edits.edit(on, some);
    };
    const inGame = edits.readGame(on);

    const reads = make('div', { className: 'implicit-now' });
    const places = make('div', { className: 'control' });
    const place = createRow('Piece', places, () => {});
    const amounts = make('div', { className: 'control' });
    const needs = createRow('Needs', amounts, () => inGame && choose({ pieces: inGame.pieces }));
    const input = make('textarea', {
        ...{ rows: 2, name: 'implicit', ariaLabel: 'Implicit' },
        placeholder: 'What it does, as players would read it',
    });
    input.oninput = () => edits.edit(on, { text: input.value });
    const words = createRow('Text', make('div', { className: 'control' }, input), () =>
        inGame ? choose({ text: inGame.text }) : edits.revert(on),
    );
    const rivals = make('p', { className: 'help beside' });

    const showReading = (now: ImplicitWords | null) => {
        const { content } = workshop.drafted;
        const lines = splitLines(now?.text ?? '');
        reads.dataset.told = `${lines.length > 0}`;
        const effects = lines.map((line) => {
            const effect = make('p', { className: 'effect' });
            appendKeywordText(effect, line, getKeywords(content), { asNamed: true });
            return effect;
        });
        const { pieces } = now ?? START;
        const goal =
            pieces === 1
                ? 'by itself'
                : `with ${pieces} ${edits.name} pieces on, this one included`;
        const isGone = now === null && on !== null;
        const button = isGone
            ? makeButton('Undo', () => edits.revert(on), { className: 'quiet' })
            : makeButton('Remove', () => edits.remove(on), { className: 'quiet' });
        button.ariaLabel = `${isGone ? 'Undo removing' : 'Remove'} the implicit ${on === null ? 'without a piece' : `of ${nameOf(on)}`}`;
        fill(
            reads,
            on !== null && makeThumbnail(content, on),
            make(
                'div',
                { className: 'reading' },
                make(
                    'p',
                    { className: 'which' },
                    on === null
                        ? 'On a piece still to be chosen'
                        : make(
                              'a',
                              { href: linkTo(workshop, { type: 'item', id: on }) },
                              content.items?.[on]?.name ?? on,
                          ),
                    edits.findChange(on) &&
                        make(
                            'span',
                            { className: 'mark' },
                            isGone ? 'to be removed from the game' : 'proposed, not in the game',
                        ),
                ),
                ...effects,
                !isGone &&
                    make(
                        'p',
                        { className: 'about' },
                        lines.length > 0
                            ? `Works ${goal}`
                            : `Still without words. It would work ${goal}`,
                    ),
            ),
            (now !== null || isGone) && button,
        );
    };

    const showRivals = () => {
        const others = listRivals(workshop.drafted.content, measure(), { id: about.id, on });
        fill(
            rivals,
            ...(others.length === 0
                ? []
                : [
                      'On the same place, so never worn at once: ',
                      ...others.flatMap(({ outfit, implicit }, index) => [
                          index > 0 && ', ',
                          make(
                              'a',
                              { href: linkTo(workshop, { type: 'outfit', id: outfit.id }) },
                              outfit.name,
                          ),
                          ` (${readImplicitPlain(implicit)})`,
                      ]),
                  ]),
        );
    };

    return {
        element: make(
            'div',
            { className: 'implicit-card', dataset: { on: on ?? '' } },
            ...[reads, place.element, rivals, needs.element, words.element],
        ),
        refresh() {
            const now = edits.read(on);
            const taken = edits.list().filter((one) => edits.read(one) !== null);
            showReading(now);
            fill(
                places,
                makeChoices(
                    'Piece',
                    edits.kinds.filter((kind) => kind === on || !taken.includes(kind)),
                    (kind) => kind === on && now !== null,
                    (kind) => {
                        // The one that it is on already leaves it open again.
                        if (kind !== on) edits.move(on, kind);
                        else if (now) edits.move(on, null);
                        else edits.revert(on);
                        if (kind !== on) onMove(kind);
                    },
                    nameOf,
                ),
            );
            fill(
                amounts,
                makeChoices(
                    'Needs',
                    PIECES,
                    (pieces) => pieces === (now ?? START).pieces,
                    (pieces) => choose({ pieces }),
                    (pieces) => (pieces === 1 ? 'only itself' : `${pieces}`),
                ),
            );
            const isEdited = now !== null && inGame !== null;
            needs.setBefore(
                isEdited && now.pieces !== inGame.pieces ? formatNeeds(inGame) : undefined,
            );
            words.setBefore(
                isEdited && now.text.trim() !== inGame.text.trim()
                    ? readImplicitPlain(inGame)
                    : undefined,
            );
            show(input, now?.text ?? '');
            showRivals();
        },
    };
}

interface CardOptions {
    about: OutfitSubject;
    measure: () => MeasuredOutfit[];
    /** Hears which piece is chosen for it. */
    onMove: (kind: string) => void;
}

/**
 * The implicits of an outfit, each with fields to propose it or to reword it, and a way to add one. `onChoose` hears which piece is
 * chosen for one.
 */
export function createImplicitFields(
    workshop: Workshop,
    about: OutfitSubject,
    measure: () => MeasuredOutfit[],
    onChoose: (kind: string) => void,
): Part {
    const edits = createImplicitEdits(workshop, about);
    const options = { about, measure, onMove: onChoose };
    const cards = make('div', { className: 'implicit-cards' });
    /** How many there were when someone asked for another one, which the draft only has once it says something. */
    let askedAt: number | undefined;
    const add = makeButton(
        'Another implicit',
        () => {
            askedAt = edits.list().length;
            refresh();
            cards.querySelector<HTMLElement>('[data-on=""] button')?.focus();
        },
        { className: 'quiet' },
    );
    let shown = new Map<string | null, Part>();
    const refresh = () => {
        const listed = edits.list();
        // It is there, with words or with a piece.
        if (listed.includes(null) || listed.length > (askedAt ?? 0)) askedAt = undefined;
        const isOpen = !listed.includes(null) && (askedAt !== undefined || listed.length === 0);
        const all = isOpen ? [...listed, null] : listed;
        // The same ones stay as they are, so that one can go on typing.
        if (all.length !== shown.size || all.some((on) => !shown.has(on))) {
            shown = new Map(
                all.map((on) => [
                    on,
                    shown.get(on) ?? createImplicitCard(workshop, edits, on, options),
                ]),
            );
            fill(cards, ...[...shown.values()].map(({ element }) => element));
        }
        for (const card of shown.values()) card.refresh();
        add.hidden = all.includes(null);
    };
    return {
        element: make(
            'section',
            { className: 'implicit' },
            make('h2', {}, 'Implicits'),
            cards,
            make(
                'div',
                { className: 'implicit-more' },
                add,
                make(
                    'p',
                    { className: 'help' },
                    'A new line starts another effect, and [[Barrier]] marks a word that the game explains. Whoever builds it goes by these words.',
                ),
            ),
        ),
        refresh,
    };
}
