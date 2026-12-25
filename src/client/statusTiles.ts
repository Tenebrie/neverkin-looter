import { getOutcome, isLocked } from '../sim/buffs.ts';
import type { Content } from '../sim/content.ts';
import { getBuffDef } from '../sim/content.ts';
import type { BuffName } from '../sim/names.ts';
import type { Actor } from '../sim/world.ts';

/** The number on the tile of a buff, as players count it. Empty for a single one, and for what fills up. */
export function describeStacks(content: Content, buff: BuffName, stacks: number): string {
    const { tile, stacksPerPoint = 1 } = getBuffDef(content, buff);
    if (tile === 'meter' || tile === 'gauge') return '';
    const count = Math.round(stacks / stacksPerPoint);
    return count > 1 ? `${count}` : '';
}

/** A status and its buildup, which share a tile. */
export interface StatusTile {
    /** What the tile is about: the status, or its buildup until it breaks out. */
    buff: BuffName;
    /** From 1, as the page counts them. */
    column: number;
    /** From 0 to 1: how far the buildup is, which fills the tile from below. */
    filled: number | undefined;
    /** The buildup neither grows nor fades, as the status lasts. */
    isWaiting: boolean;
    /** Nothing but a buildup yet, which does nothing by itself. */
    isFaint: boolean;
    /** The number on it, if it has one. */
    count: string;
}

/** Seconds that a column stays empty for whoever had it, in case they come back. */
const KEPT_SECONDS = 5;

/**
 * Gives every status a tile that it shares with its buildup, and that never moves while it is there: a column that is
 * empty stays so until something new takes it. Once nothing is left at all, they start over.
 */
export function createStatusTiles(content: Content) {
    let columns: { status: BuffName; seenAt: number }[] = [];
    const findColumn = (status: BuffName, time: number): number => {
        const own = columns.findIndex((column) => column.status === status);
        if (own >= 0) return own;
        const empty = columns.findIndex(({ seenAt }) => time - seenAt > KEPT_SECONDS);
        return empty >= 0 ? empty : columns.length;
    };
    const describe = (
        actor: Pick<Actor, 'buffs'>,
        status: BuffName,
        buildUp: BuffName | undefined,
        column: number,
    ): StatusTile => {
        const isActive = status in actor.buffs;
        const buff = isActive ? status : (buildUp ?? status);
        const filling = buildUp ?? status;
        const { tile, maxStacks = 1 } = getBuffDef(content, filling);
        const stacksOf = (name: BuffName) => actor.buffs[name]?.stacks ?? 0;
        return {
            ...{ buff, column },
            filled: tile === 'meter' ? stacksOf(filling) / maxStacks : undefined,
            isWaiting: buildUp !== undefined && isLocked(content, actor, buildUp),
            // Some already do something while they build up, such as a chill.
            isFaint: !isActive && !getBuffDef(content, buff).condition,
            count: describeStacks(content, buff, stacksOf(buff)),
        };
    };
    return {
        /** The tiles for these of an actor's buffs. Call it every frame, with a time in seconds. */
        arrange(
            actor: Pick<Actor, 'buffs'>,
            buffs: readonly BuffName[],
            time: number,
        ): StatusTile[] {
            const shown = new Map<BuffName, BuffName | undefined>();
            for (const buff of buffs) {
                const status = getOutcome(content, buff);
                if (status !== undefined) shown.set(status, buff);
                else if (!shown.has(buff)) shown.set(buff, undefined);
            }
            if (shown.size === 0) columns = [];
            // First those that have a column, so that nobody new takes it.
            for (const column of columns) if (shown.has(column.status)) column.seenAt = time;
            return [...shown].map(([status, buildUp]) => {
                const index = findColumn(status, time);
                columns[index] = { status, seenAt: time };
                return describe(actor, status, buildUp, index + 1);
            });
        },
    };
}

/** Puts a tile in its column, and shows how far its buildup is. */
export function showStatusTile(tile: HTMLElement, status: StatusTile): void {
    const { column, filled = 0, isFaint } = status;
    if (tile.style.gridColumn !== `${column}`) tile.style.gridColumn = `${column}`;
    const part = `${(filled * 100).toFixed(1)}%`;
    if (tile.style.getPropertyValue('--part') !== part) tile.style.setProperty('--part', part);
    if ('faint' in tile.dataset !== isFaint) tile.toggleAttribute('data-faint', isFaint);
}
