import { getKeyword, getKeywords } from '../client/keywords.ts';
import type { Subject } from '../net/workshopChanges.ts';
import type { Content } from '../sim/content.ts';
import { findDef } from './definitionFields.ts';
import { createNoteField, createSwitchField, createTextField } from './fieldEditors.ts';
import { listGivenKeywords, listMentions } from './keywordCatalogue.ts';
import { readPlain } from './lineWording.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import { createHeading, linkTo, makeSection } from './subjectParts.ts';
import { createWordForm } from './wordForm.ts';
import type { Workshop } from './workshopState.ts';
import { createId, findShown } from './workshopState.ts';

/** Which texts mention a keyword, with links to those that can be opened. */
function createMentions(workshop: Workshop, getWord: () => string): Part {
    const summary = make('summary');
    const links = make('div', { className: 'links' });
    const unfolding = make('details', {}, summary, links);
    return {
        element: make('div', { className: 'uses' }, unfolding),
        refresh() {
            const mentions = listMentions(workshop.drafted).get(getWord().toLowerCase()) ?? [];
            const count = mentions.length;
            summary.textContent = count === 0 ? 'Nothing mentions it' : `Mentioned by ${count}`;
            unfolding.classList.toggle('empty', count === 0);
            fill(
                links,
                ...mentions.map(({ about, name }) =>
                    about
                        ? make(
                              'a',
                              {
                                  href: linkTo(workshop, about),
                                  dataset: { key: `${about.type} ${about.id}` },
                              },
                              name,
                          )
                        : make('span', {}, name),
                ),
            );
        },
    };
}

/** One keyword of the glossary: its words, how texts write it, and who does. */
function createKeywordCard(workshop: Workshop, id: string): Part {
    const about: Subject = { type: 'keyword', id };
    const options = { workshop, about };
    const parts = [
        createHeading(workshop, about, () => []),
        createTextField({ ...options, field: 'name' }),
        createTextField({ ...options, field: 'description', rows: 3 }),
        createSwitchField({
            ...{ ...options, field: 'onlyWhereMarked' },
            hint: 'Only where a text writes [[it so]], as the word has an everyday meaning too',
        }),
        createSwitchField({
            ...{ ...options, field: 'isPlainWord' },
            hint: 'An ordinary word rather than a name, which texts write small',
        }),
        createNoteField(options),
        createMentions(workshop, () => findShown(workshop, about)?.name ?? ''),
    ];
    return {
        element: make(
            'section',
            { className: 'word', dataset: { word: id } },
            ...parts.map((part) => part.element),
        ),
        refresh: () => parts.forEach((part) => part.refresh()),
    };
}

const createNewKeywordForm = (workshop: Workshop): HTMLElement =>
    createWordForm('keyword', 'Killing Blow', (name, description) => {
        const { base, drafted, draft } = workshop;
        const taken = getKeyword(getKeywords(drafted.content), name);
        if (taken) return { refused: `“${taken.name}” is a keyword already.` };
        const isTaken = (id: string) =>
            [base, drafted.content].some((content) => findDef(content, { type: 'keyword', id }));
        draft.settle();
        draft.set({
            ...{ type: 'add', about: { type: 'keyword', id: createId(name, isTaken) }, does: '' },
            fields: { name, description },
        });
        return { added: `Added. Texts that say “${name}” explain it now.` };
    });

const listIds = ({ glossary = {} }: Content): string[] => Object.keys(glossary);

/** Every word that texts explain: those of the glossary, to edit, and those that explain themselves. */
export function createKeywordsView(workshop: Workshop): Part {
    const own = make('div', { className: 'words' });
    const given = make('table', { className: 'given-words' });
    const element = make(
        'main',
        { className: 'words-view' },
        makeSection(
            'Keywords',
            make(
                'p',
                { className: 'help' },
                'Words that tooltips highlight, and explain on a click. A text can also mark one as [[word]], or as [[other words|word]].',
            ),
            createNewKeywordForm(workshop),
            own,
        ),
        makeSection(
            'Keywords that come from damage types and buffs',
            make(
                'p',
                { className: 'help' },
                'These are explained by what they are, so there is nothing to edit here.',
            ),
            given,
        ),
    );
    let shown: string | undefined;
    let parts: Part[] = [];
    let opened: string | undefined;
    const build = (ids: readonly string[]) => {
        const cards = ids.map((id) => createKeywordCard(workshop, id));
        const others = listGivenKeywords(workshop.drafted.content).map((keyword) => ({
            keyword,
            mentions: createMentions(workshop, () => keyword.name),
        }));
        parts = [...cards, ...others.map(({ mentions }) => mentions)];
        fill(own, ...cards.map((part) => part.element));
        fill(
            given,
            ...others.map(({ keyword: { name, description }, mentions }) =>
                make(
                    'tr',
                    {},
                    make('th', {}, name),
                    make('td', { className: 'about' }, readPlain(description)),
                    make('td', {}, mentions.element),
                ),
            ),
        );
    };
    /** One without a meaning is there to be given one. */
    const openCard = (id: string) => {
        const card = element.querySelector<HTMLElement>('[data-current]');
        card?.scrollIntoView({ block: 'center' });
        const def = findDef(workshop.drafted.content, { type: 'keyword', id });
        if (def && 'description' in def && def.description === '')
            card?.querySelector<HTMLElement>('[name=description]')?.focus({ preventScroll: true });
    };
    return {
        element,
        refresh() {
            const { base, drafted, address } = workshop;
            // New ones first, as they are what one is at. Those that the draft removes stay, to be put back.
            const known = listIds(base);
            const added = listIds(drafted.content).filter((id) => !known.includes(id));
            const ids = [...added, ...known];
            if (ids.join(' ') !== shown) build(ids);
            shown = ids.join(' ');
            for (const part of parts) part.refresh();
            const { id } = address;
            for (const card of element.querySelectorAll<HTMLElement>('[data-word]'))
                card.toggleAttribute('data-current', card.dataset.word === id);
            if (id !== opened && id !== undefined && ids.includes(id))
                requestAnimationFrame(() => openCard(id));
            opened = id;
        },
    };
}
