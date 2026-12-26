import { CELLS, findCell, findStrikeCue, getCellName } from '../client/sound/strikeCells.ts';
import type { StrikeCell } from '../client/sound/strikeCells.ts';
import { STRIKE_MATERIALS, STRIKE_MOMENTS } from '../sim/strikes.ts';
import type { Part } from '../workshopKit/pageParts.ts';
import { fill, make } from '../workshopKit/pageParts.ts';
import type { Library } from './libraryState.ts';
import { countSounds, describeCount, getCueTitle } from './libraryState.ts';

/** Every cue to choose from: a grid of those of strikes, and a list of the others. */
export function createCueGrid(library: Library): Part {
    const element = make('div', { className: 'cues' });

    const isEdited = (cue: string) =>
        JSON.stringify(library.cues[cue]) !== JSON.stringify(library.base[cue]);
    const makeLink = (cue: string, text: string, isBorrowed = false) =>
        make(
            'a',
            {
                ...{ href: `#${cue}`, title: getCueTitle(cue) },
                dataset: {
                    ...{ key: `cue ${cue}`, cue },
                    ...(isBorrowed && { borrowed: '' }),
                    ...(isEdited(cue) && { edited: '' }),
                    ...(!isBorrowed && countSounds(library, cue).left === 0 && { silent: '' }),
                },
                attributes: library.chosen === cue ? { 'aria-current': 'true' } : {},
            },
            text,
        );
    const makeCell = (cell: StrikeCell) => {
        const [name, heard] = [getCellName(cell), findStrikeCue(library.cues, cell)];
        return name === heard
            ? makeLink(name, describeCount(library, name))
            : makeLink(name, `→ ${getCueTitle(heard)}`, true);
    };
    const makeRow = (material: StrikeCell['material']) =>
        make(
            'tr',
            {},
            make('th', { scope: 'row' }, material ?? 'any'),
            ...CELLS.filter((cell) => cell.material === material).map((cell) =>
                make('td', {}, makeCell(cell)),
            ),
        );

    return {
        element,
        refresh() {
            const moments = STRIKE_MOMENTS.map((moment) => make('th', { scope: 'col' }, moment));
            const others = Object.keys(library.cues).filter((cue) => !findCell(cue));
            fill(
                element,
                make('h2', {}, 'Strikes'),
                make(
                    'table',
                    { className: 'strikes' },
                    make('thead', {}, make('tr', {}, make('td'), ...moments)),
                    make('tbody', {}, ...[undefined, ...STRIKE_MATERIALS].map(makeRow)),
                ),
                make(
                    'p',
                    { className: 'help' },
                    'An arrow says what a cell without sounds of its own borrows.',
                ),
                make('h2', {}, 'Everything else'),
                make(
                    'div',
                    { className: 'others' },
                    ...others.map((cue) =>
                        make(
                            'div',
                            { className: 'other' },
                            make('span', {}, getCueTitle(cue)),
                            makeLink(cue, describeCount(library, cue)),
                        ),
                    ),
                ),
            );
        },
    };
}
