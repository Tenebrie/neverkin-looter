import type { SimEvent } from '../sim/events.ts';
import type { Actor } from '../sim/world.ts';
import { createReader, createWriter } from './bytes.ts';

export interface Snapshot {
    tick: number;
    paused: boolean;
    /** The last input from the receiving player that this includes. */
    ack: number;
    /**
     * The receiving player is exact. Everyone else is rounded, and lacks what clients have no use
     * for: their velocity, aim, leftover, luck, cooldowns and respawn time are placeholders.
     */
    actors: Actor[];
    /** Everything that happened since the previous snapshot. */
    events: TimedEvent[];
}

export interface TimedEvent {
    tick: number;
    event: SimEvent;
}

// Rounding for everyone but the receiving player, in steps per unit.
const POSITION_STEPS = 256;
const HEALTH_STEPS = 16;
const ELAPSED_STEPS = 16;
/** Steps in a full turn. */
const FACING_STEPS = 256;
const EVENT_DECIMALS = 1000;

// Which parts of an actor follow.
const KIND = 1;
const POSITION = 2;
const FACING = 4;
const HEALTH = 8;
const ACTION = 16;
const LABEL = 32;

// What follows about the receiving player.
const OWN = 1;
const OWN_LABEL = 2;

/** An actor in whole steps. `kind` and `skill` are positions in the list of names. */
interface Rough {
    kind: number;
    x: number;
    y: number;
    facing: number;
    health: number;
    /** One more than the position of the name. 0 means no action. */
    skill: number;
    executed: number;
    elapsed: number;
    /** Empty if there is none. */
    label: string;
}

const UNKNOWN: Rough = {
    kind: -1,
    x: 0,
    y: 0,
    facing: 0,
    health: 0,
    skill: 0,
    executed: 0,
    elapsed: 0,
    label: '',
};

/** Both sides assume that actions progress by one per tick, so only exceptions are sent. */
const afterTicks = (rough: Rough, ticks: number): Rough =>
    rough.skill > 0 ? { ...rough, elapsed: rough.elapsed + ticks * ELAPSED_STEPS } : rough;

/**
 * Encodes snapshots for one player, each as the difference from the one before. That relies on the
 * connection delivering every message in order.
 */
export function createSnapshotEncoder(ownId: number) {
    const names = new Map<string, number>();
    let known = new Map<number, Rough>();
    let knownExact: number[] = [];
    let knownLabel = '';
    let lastTick = 0;

    const nameOf = (name: string) => names.get(name) ?? 0;

    const toExact = (actor: Actor): number[] => {
        const { id, kind, position, velocity, facing, health, respawnIn, leftover, action } = actor;
        return [
            id,
            nameOf(kind),
            position.x,
            position.y,
            velocity.x,
            velocity.y,
            facing,
            health,
            respawnIn,
            leftover,
            action ? nameOf(action.skill) + 1 : 0,
            action?.executed ? 1 : 0,
            action?.elapsed ?? 0,
            action?.aim.x ?? 0,
            action?.aim.y ?? 0,
            actor.luck,
        ];
    };

    const toRough = ({ kind, position, facing, health, action, label = '' }: Actor): Rough => {
        const turn = Math.round((facing / (Math.PI * 2)) * FACING_STEPS);
        return {
            kind: nameOf(kind),
            x: Math.round(position.x * POSITION_STEPS),
            y: Math.round(position.y * POSITION_STEPS),
            facing: ((turn % FACING_STEPS) + FACING_STEPS) % FACING_STEPS,
            // Round up, so that nobody looks dead before they are.
            health: Math.ceil(health * HEALTH_STEPS),
            skill: action ? nameOf(action.skill) + 1 : 0,
            executed: action?.executed ? 1 : 0,
            elapsed: action ? Math.round(action.elapsed * ELAPSED_STEPS) : 0,
            label,
        };
    };

    return (snapshot: Snapshot): Uint8Array<ArrayBuffer> => {
        const { tick, paused, ack, actors, events } = snapshot;
        const writer = createWriter();
        writer.uint(tick);
        writer.byte(paused ? 1 : 0);
        writer.uint(ack);

        const newNames = new Set<string>();
        for (const { id, kind, action, cooldowns } of actors) {
            if (!names.has(kind)) newNames.add(kind);
            const skills = [
                ...(action ? [action.skill] : []),
                ...(id === ownId ? Object.keys(cooldowns) : []),
            ];
            for (const skill of skills) if (!names.has(skill)) newNames.add(skill);
        }
        writer.uint(newNames.size);
        for (const name of newNames) {
            names.set(name, names.size);
            writer.text(name);
        }

        const own = actors.find(({ id }) => id === ownId);
        const exact = own ? toExact(own) : [];
        const changes = exact.flatMap((value, index) =>
            Object.is(value, knownExact[index]) ? [] : [{ value, index }],
        );
        const label = own?.label ?? '';
        writer.byte((own ? OWN : 0) | (label !== knownLabel ? OWN_LABEL : 0));
        if (label !== knownLabel) writer.text(label);
        knownLabel = label;
        writer.uint(changes.reduce((mask, { index }) => mask | (1 << index), 0));
        for (const { value } of changes) writer.float(value);
        const cooling = Object.entries(own?.cooldowns ?? {});
        writer.uint(cooling.length);
        for (const [skill, ticks] of cooling) {
            writer.uint(nameOf(skill));
            writer.float(ticks);
        }
        knownExact = exact;

        const others = actors.filter(({ id }) => id !== ownId).sort((a, b) => a.id - b.id);
        const next = new Map(others.map((actor) => [actor.id, toRough(actor)]));
        const gone = [...known.keys()].filter((id) => !next.has(id));
        writer.uint(gone.length);
        for (const id of gone) writer.uint(id);

        const updates = [...next].flatMap(([id, now]) => {
            const before = afterTicks(known.get(id) ?? UNKNOWN, tick - lastTick);
            const parts =
                (now.kind !== before.kind ? KIND : 0) |
                (now.x !== before.x || now.y !== before.y ? POSITION : 0) |
                (now.facing !== before.facing ? FACING : 0) |
                (now.health !== before.health ? HEALTH : 0) |
                (now.label !== before.label ? LABEL : 0) |
                (now.skill !== before.skill ||
                now.executed !== before.executed ||
                now.elapsed !== before.elapsed
                    ? ACTION
                    : 0);
            return parts > 0 ? [{ id, now, before, parts }] : [];
        });
        writer.uint(updates.length);
        let previousId = 0;
        for (const { id, now, before, parts } of updates) {
            writer.uint(id - previousId);
            previousId = id;
            writer.byte(parts);
            if (parts & KIND) writer.uint(now.kind);
            if (parts & POSITION) {
                writer.int(now.x - before.x);
                writer.int(now.y - before.y);
            }
            if (parts & FACING) writer.byte(now.facing);
            if (parts & HEALTH) writer.uint(now.health);
            if (parts & LABEL) writer.text(now.label);
            if (parts & ACTION) {
                writer.uint(now.skill);
                if (now.skill > 0) {
                    writer.byte(now.executed);
                    writer.uint(now.elapsed);
                }
            }
        }
        known = next;
        lastTick = tick;

        writer.text(events.length > 0 ? JSON.stringify(events, roundNumbers) : '');
        return writer.finish();
    };
}

const roundNumbers = (_key: string, value: unknown): unknown =>
    typeof value === 'number' ? Math.round(value * EVENT_DECIMALS) / EVENT_DECIMALS : value;

/** Decodes what one encoder produced, in the same order. */
export function createSnapshotDecoder() {
    const names: string[] = [];
    const known = new Map<number, Rough>();
    let exact: number[] = [];
    let cooldowns: Actor['cooldowns'] = {};
    let label = '';
    let lastTick = 0;

    const nameAt = (index: number) => names[index] ?? '';

    const fromExact = (): Actor => {
        const at = (index: number) => exact[index] ?? 0;
        const skill = at(10);
        return {
            id: at(0),
            kind: nameAt(at(1)),
            position: { x: at(2), y: at(3) },
            velocity: { x: at(4), y: at(5) },
            facing: at(6),
            health: at(7),
            respawnIn: at(8),
            leftover: at(9),
            luck: at(15),
            cooldowns,
            ...(label && { label }),
            action:
                skill > 0
                    ? {
                          skill: nameAt(skill - 1),
                          executed: at(11) === 1,
                          elapsed: at(12),
                          aim: { x: at(13), y: at(14) },
                      }
                    : null,
        };
    };

    const fromRough = (id: number, rough: Rough): Actor => {
        const position = { x: rough.x / POSITION_STEPS, y: rough.y / POSITION_STEPS };
        return {
            id,
            kind: nameAt(rough.kind),
            position,
            velocity: { x: 0, y: 0 },
            facing: (rough.facing / FACING_STEPS) * Math.PI * 2,
            health: rough.health / HEALTH_STEPS,
            respawnIn: 0,
            leftover: 0,
            luck: 0,
            cooldowns: {},
            ...(rough.label && { label: rough.label }),
            action:
                rough.skill > 0
                    ? {
                          skill: nameAt(rough.skill - 1),
                          executed: rough.executed === 1,
                          elapsed: rough.elapsed / ELAPSED_STEPS,
                          aim: { ...position },
                      }
                    : null,
        };
    };

    return (bytes: Uint8Array): Snapshot => {
        const reader = createReader(bytes);
        const tick = reader.uint();
        const paused = reader.byte() === 1;
        const ack = reader.uint();
        for (let left = reader.uint(); left > 0; left--) names.push(reader.text());

        const ownParts = reader.byte();
        const hasOwn = (ownParts & OWN) !== 0;
        if (ownParts & OWN_LABEL) label = reader.text();
        const mask = reader.uint();
        if (!hasOwn) exact = [];
        for (let index = 0; mask >> index; index++) {
            if (mask & (1 << index)) exact[index] = reader.float();
        }
        cooldowns = {};
        for (let left = reader.uint(); left > 0; left--) {
            const skill = nameAt(reader.uint());
            cooldowns[skill] = reader.float();
        }

        for (let left = reader.uint(); left > 0; left--) known.delete(reader.uint());
        for (const [id, rough] of known) known.set(id, afterTicks(rough, tick - lastTick));
        lastTick = tick;

        let id = 0;
        for (let left = reader.uint(); left > 0; left--) {
            id += reader.uint();
            const parts = reader.byte();
            const rough = { ...(known.get(id) ?? UNKNOWN) };
            if (parts & KIND) rough.kind = reader.uint();
            if (parts & POSITION) {
                rough.x += reader.int();
                rough.y += reader.int();
            }
            if (parts & FACING) rough.facing = reader.byte();
            if (parts & HEALTH) rough.health = reader.uint();
            if (parts & LABEL) rough.label = reader.text();
            if (parts & ACTION) {
                rough.skill = reader.uint();
                rough.executed = rough.skill > 0 ? reader.byte() : 0;
                rough.elapsed = rough.skill > 0 ? reader.uint() : 0;
            }
            known.set(id, rough);
        }

        const events = reader.text();
        const others = [...known].map(([otherId, rough]) => fromRough(otherId, rough));
        return {
            tick,
            paused,
            ack,
            actors: hasOwn ? [fromExact(), ...others] : others,
            events: events ? (JSON.parse(events) as TimedEvent[]) : [],
        };
    };
}
