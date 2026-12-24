import type { DraftedContent } from './applyDraft.ts';
import { toTitle } from './catalogue.ts';
import type { Issue } from './issueRules.ts';
import { issueRules } from './issueRules.ts';
import type { Part } from './pageParts.ts';
import { fill, make } from './pageParts.ts';
import { linkTo } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';
import { findShown } from './workshopState.ts';

const counts = new WeakMap<DraftedContent, number>();

/** Counted again only when the draft has changed. */
export function countIssues({ drafted }: Workshop): number {
    const count =
        counts.get(drafted) ?? issueRules.reduce((sum, rule) => sum + rule.find(drafted).length, 0);
    counts.set(drafted, count);
    return count;
}

/** What the rules find wrong with items and affixes, as the draft has them. */
export function createIssuesView(workshop: Workshop): Part {
    const element = make('main', { className: 'issues' });
    const getName = ({ about }: Issue) =>
        about.type === 'place' ? toTitle(about.id) : findShown(workshop, about)?.name || about.id;
    return {
        element,
        refresh() {
            fill(
                element,
                ...issueRules.map(({ id, title, help, find }) => {
                    const found = find(workshop.drafted);
                    return make(
                        'section',
                        { dataset: { rule: id } },
                        make(
                            'h2',
                            {},
                            title,
                            make('span', { className: 'about' }, `${found.length}`),
                        ),
                        make('p', { className: 'help' }, help),
                        ...found.map((issue, index) =>
                            make(
                                'a',
                                {
                                    className: 'row',
                                    href: linkTo(workshop, issue.about),
                                    dataset: { key: `${id} ${index}` },
                                },
                                make('span', { className: 'name' }, getName(issue)),
                                make('span', { className: 'about' }, issue.about.type),
                                make('span', {}, issue.text),
                            ),
                        ),
                        found.length === 0 && make('p', { className: 'empty' }, 'None.'),
                    );
                }),
            );
        },
    };
}
