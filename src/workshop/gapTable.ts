import { getStatName } from '../client/statText.ts';
import { describeLevels } from '../net/workshopChangeText.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import type { Company, LevelRange, MeasuredOutfit } from './outfitMeasures.ts';
import { COMPANIES, DEFENCES, groupByPair, isInRange } from './outfitMeasures.ts';
import { formatLevels, makeStatIcon } from './outfitParts.ts';
import { linkTo } from './subjectParts.ts';
import type { Workshop } from './workshopState.ts';

/** Which outfits defend in which way and give what else, so that the empty cells show what nobody wears yet. */
export function createGapTable(workshop: Workshop) {
    const caption = make('p', { className: 'about' });
    const table = make('table');
    const others = make('p', { className: 'about' });
    const element = make(
        'section',
        { className: 'gaps' },
        make('h2', {}, 'Which stats go together'),
        caption,
        table,
        others,
    );
    const makeLink = ({ id, name, levels }: MeasuredOutfit) =>
        make(
            'a',
            { href: linkTo(workshop, { type: 'outfit', id }) },
            name,
            make('span', { className: 'about' }, ` ${formatLevels(levels)}`),
        );
    return {
        element,
        /** Goes by the levels alone, as with fewer outfits, a cell would be empty for another reason. */
        show(all: readonly MeasuredOutfit[], range: LevelRange): void {
            const { content } = workshop.drafted;
            const inRange = all.filter((one) => isInRange(one, range));
            const byPair = groupByPair(inRange);
            const makeName = (company: Company) =>
                company === 'nothing'
                    ? ['Nothing else']
                    : company === 'resistance'
                      ? ['A resistance']
                      : [makeStatIcon(content, company), getStatName(content, company)];
            const makeCell = (defence: string, company: Company) => {
                // It can't go with itself.
                if (defence === company) return make('td', { dataset: { cell: 'none' } });
                const found = byPair.get(`${defence} ${company}`) ?? [];
                return make(
                    'td',
                    {
                        dataset: {
                            cell: found.length > 0 ? 'worn' : 'empty',
                            pair: `${defence} ${company}`,
                        },
                    },
                    ...found.map(makeLink),
                );
            };
            fill(
                table,
                make(
                    'thead',
                    {},
                    make(
                        'tr',
                        {},
                        make('th'),
                        ...DEFENCES.map((stat) => make('th', {}, ...makeName(stat))),
                    ),
                ),
                make(
                    'tbody',
                    {},
                    ...COMPANIES.map((company) =>
                        make(
                            'tr',
                            {},
                            make('th', {}, ...makeName(company)),
                            ...DEFENCES.map((defence) => makeCell(defence, company)),
                        ),
                    ),
                ),
            );
            const pairs = [...byPair.keys()].filter((pair) => pair !== 'none').length;
            const count = DEFENCES.length * (COMPANIES.length - 1);
            const { from, to } = range;
            const levels =
                from === 0 && to === 0
                    ? 'any level'
                    : describeLevels({ from: from || 1, ...(to !== 0 && { to }) });
            caption.textContent = `${pairs} of ${count} pairs have an outfit at ${levels}. Dark cells are free.`;
            const undefended = byPair.get('none') ?? [];
            fill(
                others,
                ...(undefended.length > 0
                    ? ['Without any of the three: ', ...undefended.map(makeLink)]
                    : []),
            );
        },
    };
}
