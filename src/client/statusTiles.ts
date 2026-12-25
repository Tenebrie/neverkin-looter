import { getOutcome } from '../sim/buffs.ts';
import type { Content } from '../sim/content.ts';
import { getBuffDef } from '../sim/content.ts';
import type { BuffName } from '../sim/names.ts';

/** The number on the tile of a buff, as players count it. Empty for a single one, and for what fills up. */
export function describeStacks(content: Content, buff: BuffName, stacks: number): string {
    const { tile, stacksPerPoint = 1 } = getBuffDef(content, buff);
    if (tile === 'meter' || tile === 'gauge') return '';
    const count = Math.round(stacks / stacksPerPoint);
    return count > 1 ? `${count}` : '';
}

/** Where the tile of a buff lies: a buildup is right under what it leads to. */
export interface TilePlace {
    /** From 1, as the page counts them. */
    column: number;
    row: 'status' | 'buildUp' | 'alone';
}

/**
 * Gives every buff a column that it shares with its buildup. Columns keep their order for as long as either of the
 * two is there, so that a tile never jumps when the buildup breaks out.
 */
export function createTileColumns(content: Content) {
    let columns: BuffName[] = [];
    const pairs = new Set(
        Object.keys(content.buffs ?? {}).flatMap((name) => getOutcome(content, name) ?? []),
    );
    const getColumn = (buff: BuffName) => getOutcome(content, buff) ?? buff;
    return {
        place(buffs: readonly BuffName[]): Map<BuffName, TilePlace> {
            const wanted = new Set(buffs.map(getColumn));
            const kept = columns.filter((name) => wanted.has(name));
            columns = [...kept, ...[...wanted].filter((name) => !kept.includes(name))];
            return new Map(
                buffs.map((buff) => {
                    const status = getColumn(buff);
                    const row = status !== buff ? 'buildUp' : pairs.has(buff) ? 'status' : 'alone';
                    return [buff, { column: columns.indexOf(status) + 1, row }];
                }),
            );
        },
    };
}

/** Puts a tile in its place in a grid. */
export function placeTile(tile: HTMLElement, { column, row }: TilePlace): void {
    if (tile.style.gridColumn !== `${column}`) tile.style.gridColumn = `${column}`;
    if (tile.dataset.row !== row) tile.dataset.row = row;
}
