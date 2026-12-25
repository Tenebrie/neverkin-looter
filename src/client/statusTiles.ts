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

/** Seconds that a column stays empty for whoever had it, in case they come back. */
const KEPT_SECONDS = 5;

/**
 * Gives every buff a column that it shares with its buildup. No tile ever moves while it is there: a column that is
 * empty stays so until something new takes it. Once nothing is left at all, they start over.
 */
export function createTileColumns(content: Content) {
    let columns: { status: BuffName; seenAt: number }[] = [];
    const pairs = new Set(
        Object.keys(content.buffs ?? {}).flatMap((name) => getOutcome(content, name) ?? []),
    );
    const findColumn = (status: BuffName, time: number): number => {
        const own = columns.findIndex((column) => column.status === status);
        if (own >= 0) return own;
        const empty = columns.findIndex(({ seenAt }) => time - seenAt > KEPT_SECONDS);
        return empty >= 0 ? empty : columns.length;
    };
    return {
        /** Call it every frame, with a time in seconds. */
        place(buffs: readonly BuffName[], time: number): Map<BuffName, TilePlace> {
            if (buffs.length === 0) columns = [];
            const shown = buffs.map((buff) => ({
                buff,
                status: getOutcome(content, buff) ?? buff,
            }));
            // First those that have a column, so that nobody new takes it.
            for (const column of columns)
                if (shown.some(({ status }) => status === column.status)) column.seenAt = time;
            return new Map(
                shown.map(({ buff, status }) => {
                    const column = findColumn(status, time);
                    columns[column] = { status, seenAt: time };
                    const row = status !== buff ? 'buildUp' : pairs.has(buff) ? 'status' : 'alone';
                    return [buff, { column: column + 1, row }];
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
