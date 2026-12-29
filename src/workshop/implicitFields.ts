import { appendKeywordText, getKeywords } from '../client/keywords.ts';
import { splitLines } from '../client/statText.ts';
import type { ImplicitWords, OutfitSubject } from '../net/workshopChanges.ts';
import { OTHER_PIECES } from '../sim/wornAffixes.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make, makeChoices } from '../workshopKit/pageParts.ts';
import { findOutfitById } from './catalogue.ts';
import { getChangeKey } from './draft.ts';
import { createRow, show } from './fieldEditors.ts';
import { NO_IMPLICIT, readImplicit } from './implicitWords.ts';
import type { MeasuredOutfit } from './outfitMeasures.ts';
import { listRivals } from './outfitMeasures.ts';
import { getPieceName, readImplicitPlain } from './outfitParts.ts';
import { linkTo, makeThumbnail } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';

/**
 * The implicit of an outfit as players read it, and below it the fields to propose one or to reword it. `onChoose` hears which piece
 * is chosen for it.
 */
export function createImplicitFields(
    workshop: Workshop,
    about: OutfitSubject,
    measure: () => MeasuredOutfit[],
    onChoose: (kind: string) => void,
): Part {
    const outfit = findOutfitById(about.id);
    const { kinds = [], name = about.id } = outfit ?? {};
    const inGame = outfit ? readImplicit(workshop.base, outfit) : NO_IMPLICIT;
    const key = getChangeKey({ type: 'implicit', about, from: inGame, to: inGame });
    const getChange = () => {
        const change = workshop.draft.find(key)?.change;
        return change?.type === 'implicit' ? change : undefined;
    };
    const read = (): ImplicitWords => getChange()?.to ?? inGame;
    const edit = (some: Partial<ImplicitWords>) =>
        workshop.draft.set({ type: 'implicit', about, from: inGame, to: { ...read(), ...some } });
    /** For what isn't typed letter by letter. */
    const choose = (some: Partial<ImplicitWords>) => {
        workshop.draft.settle();
        edit(some);
    };
    const nameOf = (kind: string) => getPieceName(workshop.drafted.content, about.id, kind);

    const reads = make('div', { className: 'implicit-now' });
    const pieces = make('div', { className: 'control' });
    const piece = createRow('Piece', pieces, () => choose({ on: inGame.on }));
    const input = make('textarea', {
        ...{ rows: 2, name: 'implicit', ariaLabel: 'Implicit' },
        placeholder: 'What it does, as players would read it',
    });
    input.oninput = () => edit({ text: input.value });
    const words = createRow('Text', make('div', { className: 'control' }, input), () =>
        choose({ text: inGame.text }),
    );
    const rivals = make('p', { className: 'help beside' });
    const help = make(
        'p',
        { className: 'help beside' },
        'A new line starts another effect, and [[Barrier]] marks a word that the game explains. Whoever builds it goes by these words.',
    );

    const showReading = ({ on, text }: ImplicitWords) => {
        const { content } = workshop.drafted;
        const lines = splitLines(text);
        reads.dataset.told = `${lines.length > 0}`;
        const effects = lines.map((line) => {
            const effect = make('p', { className: 'effect' });
            appendKeywordText(effect, line, getKeywords(content), { asNamed: true });
            return effect;
        });
        fill(
            reads,
            on !== null && makeThumbnail(content, on),
            make(
                'div',
                {},
                make(
                    'p',
                    { className: 'which' },
                    on === null
                        ? lines.length > 0
                            ? 'On a piece still to be chosen'
                            : 'No implicit yet'
                        : make(
                              'a',
                              { href: linkTo(workshop, { type: 'item', id: on }) },
                              content.items?.[on]?.name ?? on,
                          ),
                    getChange() && make('span', { className: 'mark' }, 'proposed, not in the game'),
                ),
                ...(effects.length > 0
                    ? effects
                    : on === null
                      ? []
                      : [make('p', { className: 'about' }, 'Still without words')]),
                make(
                    'p',
                    { className: 'about' },
                    `${lines.length > 0 ? 'Works' : 'It would work'} with ${OTHER_PIECES} other ${name} pieces on, whichever they are`,
                ),
            ),
        );
    };

    return {
        element: make(
            'section',
            { className: 'implicit' },
            make('h2', {}, 'Implicit'),
            reads,
            piece.element,
            rivals,
            words.element,
            help,
        ),
        refresh() {
            const { content } = workshop.drafted;
            const now = read();
            const change = getChange();
            showReading(now);
            fill(
                pieces,
                makeChoices(
                    'Piece',
                    kinds,
                    (kind) => kind === now.on,
                    (kind) => {
                        choose({ on: kind === now.on ? null : kind });
                        if (kind !== now.on) onChoose(kind);
                    },
                    nameOf,
                ),
            );
            const { from } = change ?? { from: now };
            piece.setBefore(
                from.on === now.on ? undefined : from.on === null ? 'none' : nameOf(from.on),
            );
            words.setBefore(
                from.text.trim() === now.text.trim()
                    ? undefined
                    : readImplicitPlain(from) || 'nothing',
            );
            show(input, now.text);
            const others = listRivals(content, measure(), { id: about.id, implicit: now });
            fill(
                rivals,
                ...(others.length === 0
                    ? []
                    : [
                          'On the same place, so never worn at once: ',
                          ...others.flatMap((one, index) => [
                              index > 0 && ', ',
                              make(
                                  'a',
                                  { href: linkTo(workshop, { type: 'outfit', id: one.id }) },
                                  one.name,
                              ),
                              ` (${readImplicitPlain(one.implicit)})`,
                          ]),
                      ]),
            );
        },
    };
}
