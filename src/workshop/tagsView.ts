import type { Subject } from '../net/workshopChanges.ts';
import { getTagName } from '../net/workshopChangeText.ts';
import type { Content } from '../sim/content.ts';
import type { Named } from './catalogue.ts';
import { createNoteField, createTextField } from './fieldEditors.ts';
import type { Part } from './pageParts.ts';
import { fill, make } from './pageParts.ts';
import { createHeading, makeSection } from './subjectParts.ts';
import {
    describeWeaponTag,
    listAffixesAsking,
    listItemsTagged,
    listOwnTags,
    listSkillsNeeding,
    listWeaponTags,
} from './tagCatalogue.ts';
import type { Workshop } from './workshopState.ts';
import { createId, findShown, removeTag } from './workshopState.ts';

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Who has a tag and who asks for it, with links there. The items unfold, as weapons have many in common. */
function createUses(workshop: Workshop, tag: string): Part {
    const summary = make('summary');
    const items = make('div', { className: 'links' });
    const unfolding = make('details', {}, summary, items);
    const askers = make('div', { className: 'links' });
    const makeLinks = (
        view: 'items' | 'affixes',
        some: readonly Named<{ name: string }>[],
    ): HTMLElement[] =>
        some.map(([id, { name }]) =>
            make('a', { href: workshop.link({ view, id }), dataset: { key: id } }, name || id),
        );
    return {
        element: make('div', { className: 'uses' }, unfolding, askers),
        refresh() {
            const { content } = workshop.drafted;
            const some = listItemsTagged(content, tag);
            const affixes = listAffixesAsking(content, tag);
            const skills = listSkillsNeeding(content, tag);
            summary.textContent =
                some.length === 0 ? 'No item has it' : plural(some.length, 'item');
            unfolding.classList.toggle('empty', some.length === 0);
            fill(items, ...makeLinks('items', some));
            fill(
                askers,
                make(
                    'span',
                    { className: 'about' },
                    affixes.length + skills.length === 0 ? 'Nothing asks for it' : 'Asked for by',
                ),
                ...makeLinks('affixes', affixes),
                ...skills.map((name) => make('span', {}, `${name} (skill)`)),
            );
        },
    };
}

/** What goes with a tag when it is removed. */
function describeRemoval(content: Content, tag: string): string {
    const [items, affixes, skills] = [
        listItemsTagged(content, tag),
        listAffixesAsking(content, tag),
        listSkillsNeeding(content, tag),
    ];
    const parts = [
        items.length > 0 ? plural(items.length, 'item') : '',
        affixes.length > 0 ? plural(affixes.length, 'affix').replace('affixs', 'affixes') : '',
    ].filter(Boolean);
    const needed =
        skills.length > 0
            ? ` ${skills.join(' and ')} will still need it, which only code changes.`
            : '';
    return parts.length === 0 && needed === ''
        ? ''
        : `Removing it takes it off ${parts.join(' and ') || 'nothing'}.${needed}`;
}

/** One tag that items can be given: its words, its uses, and the way to remove it. */
function createOwnTag(workshop: Workshop, id: string): Part {
    const about: Subject = { type: 'tag', id };
    const removal = make('p', { className: 'help' });
    const parts = [
        createHeading(
            workshop,
            about,
            () => [],
            () => removeTag(workshop, id),
        ),
        createTextField({ workshop, about, field: 'name' }),
        createTextField({ workshop, about, field: 'description' }),
        createNoteField({ workshop, about }),
        createUses(workshop, id),
    ];
    const element = make(
        'section',
        { className: 'tag', dataset: { tag: id } },
        ...parts.map((part) => part.element),
        removal,
    );
    return {
        element,
        refresh() {
            for (const part of parts) part.refresh();
            const { content } = workshop.drafted;
            removal.textContent = content.itemTags?.[id] ? describeRemoval(content, id) : '';
        },
    };
}

/** Asks for a name and a meaning. The name in the code follows from the first. */
function createNewTagForm(workshop: Workshop): HTMLElement {
    const name = make('input', {
        ...{ type: 'text', name: 'new-name', ariaLabel: 'Name of the new tag', required: true },
        ...{ autocomplete: 'off', placeholder: 'Name, such as barbed' },
    });
    const meaning = make('input', {
        ...{ type: 'text', name: 'new-meaning', ariaLabel: 'Meaning of the new tag' },
        ...{ required: true, autocomplete: 'off', placeholder: 'What it means, in a few words' },
    });
    const answer = make('p', { className: 'answer', attributes: { role: 'status' } });
    const form = make(
        'form',
        { className: 'new-tag' },
        name,
        meaning,
        make('button', {}, 'Add tag'),
    );
    form.onsubmit = (event) => {
        event.preventDefault();
        const { base, drafted, draft } = workshop;
        const words = name.value.trim();
        const wanted = createId(words, () => false);
        const taken = [
            ...listWeaponTags(drafted.content),
            ...[base, drafted.content].flatMap(listOwnTags),
        ];
        if (taken.includes(wanted)) {
            answer.textContent = `There is a tag “${getTagName(drafted.content, wanted)}” already.`;
            return;
        }
        draft.settle();
        draft.set({
            ...{ type: 'add', about: { type: 'tag', id: wanted }, does: '' },
            fields: { name: words, description: meaning.value.trim() },
        });
        answer.textContent = `Added. Put it on an item, and ask for it on an affix.`;
        form.reset();
        name.focus();
    };
    return make('div', {}, form, answer);
}

/** Every tag: those that items can be given, to edit, and those that weapons have anyway. */
export function createTagsView(workshop: Workshop): Part {
    const own = make('div', { className: 'own-tags' });
    const fromWeapon = make('table', { className: 'weapon-tags' });
    const element = make(
        'main',
        { className: 'tags-view' },
        makeSection(
            'Tags that items can be given',
            make(
                'p',
                { className: 'help' },
                'What an item is, for affixes and skills to ask for. Which item has which is on the item’s page.',
            ),
            createNewTagForm(workshop),
            own,
        ),
        makeSection(
            'Tags that come from the weapon',
            make(
                'p',
                { className: 'help' },
                'What a weapon has for being what it is, so there is nothing to edit here.',
            ),
            fromWeapon,
        ),
    );
    let shown: string | undefined;
    let parts: Part[] = [];
    let opened: string | undefined;
    const build = (owned: readonly string[], derived: readonly string[]) => {
        const { content } = workshop.drafted;
        const cards = owned.map((id) => createOwnTag(workshop, id));
        const uses = derived.map((tag) => createUses(workshop, tag));
        parts = [...cards, ...uses];
        fill(own, ...cards.map((part) => part.element));
        fill(
            fromWeapon,
            ...derived.map((tag, index) =>
                make(
                    'tr',
                    { dataset: { tag } },
                    make('th', {}, getTagName(content, tag)),
                    make('td', { className: 'about' }, describeWeaponTag(content, tag)),
                    make('td', {}, uses[index]?.element),
                ),
            ),
        );
    };
    return {
        element,
        refresh() {
            const { base, drafted, address } = workshop;
            // Those that the draft removes stay, to be put back.
            const owned = [...new Set([base, drafted.content].flatMap(listOwnTags))];
            const derived = listWeaponTags(drafted.content);
            const key = [...owned, '', ...derived].join(' ');
            if (key !== shown) build(owned, derived);
            shown = key;
            for (const part of parts) part.refresh();
            const { id } = address;
            for (const tagged of element.querySelectorAll<HTMLElement>('[data-tag]'))
                tagged.toggleAttribute('data-current', tagged.dataset.tag === id);
            if (id !== opened && id !== undefined && findShown(workshop, { type: 'tag', id }))
                requestAnimationFrame(() =>
                    element.querySelector('[data-current]')?.scrollIntoView({ block: 'center' }),
                );
            opened = id;
        },
    };
}
