import { getChangeKey } from './draft.ts';
import type { UpgradeEntries } from '../workshopKit/changeDraft.ts';
import type { Change, RollsOnValue } from '../net/workshopChanges.ts';
import type { AffixDef, SlotRule } from '../sim/affixes.ts';
import type { Content } from '../sim/content.ts';
import { hasTag } from '../sim/itemTags.ts';
import { listTemplatesOf } from './applyDraft.ts';
import { getPlaces, listItems } from './catalogue.ts';
import { USUAL_PIECES } from './implicitWords.ts';
import { getLineShape } from './lineWording.ts';
import { listNumbers, mapNumbers } from '../net/lineTemplate.ts';

// Drafts from when an affix had a list of slots in `rollsOn` and one tag for all weapons in `onWeapons`,
// and when only weapons had tags, in `weapon.tags`. And from when a rewording was only `to`, what the line
// says for one value, without what in it goes with that. And from when an outfit had one implicit, which named its piece and always
// needed three.

type OldWeapons = { with: string } | { without: string } | null;
type OldFields = Record<string, unknown>;
/** Only read once `isOld` has looked at it, and checked as a whole after this. */
interface OldEntry {
    change: { type: string; about: { type: string; id: string }; fields?: OldFields } & OldFields;
    sentIn?: string;
}

/** An implicit as it was, with its piece, or one that lacks both for none. */
interface OldImplicit {
    on: string | null;
    text: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);
const isEntry = (value: unknown): value is OldEntry =>
    isRecord(value) && isRecord(value.change) && isRecord(value.change.about);

const isListOfNames = (value: unknown): value is string[] =>
    Array.isArray(value) && value.every((one) => typeof one === 'string');

const isOldImplicit = (value: unknown): value is OldImplicit =>
    isRecord(value) &&
    (value.on === null || typeof value.on === 'string') &&
    typeof value.text === 'string';

/** What was one implicit for the outfit as one change for each piece that it was about. */
function splitImplicit({ type, about, from, to }: OldEntry['change']): unknown[] {
    if (!isOldImplicit(from) || !isOldImplicit(to)) return [];
    const toWords = (one: OldImplicit, on: string | null) =>
        one.on !== on || (on === null && one.text.trim() === '')
            ? null
            : { pieces: USUAL_PIECES, text: one.text };
    return [...new Set([from.on, to.on])].map((on) => ({
        ...{ type, about, on },
        ...{ from: toWords(from, on), to: toWords(to, on) },
    }));
}

export function createDraftUpgrade(base: Content): UpgradeEntries {
    const weapons = listItems(base).flatMap(([, def]) =>
        def.weapon ? [{ ...def, weapon: def.weapon }] : [],
    );
    const weaponSlots = new Set(weapons.flatMap(getPlaces));

    /** What it said about weapons as a rule of today, or undefined if it left none. */
    const toRule = (old: OldWeapons): SlotRule | undefined => {
        if (!old) return 'any';
        if ('with' in old) return [old.with];
        const kinds = [...new Set(weapons.map(({ weapon }) => weapon.kind))];
        const [first, ...others] = kinds.filter((kind) =>
            weapons.every((def) => def.weapon.kind !== kind || !hasTag(def, old.without)),
        );
        if (first === undefined) return undefined;
        return others.length + 1 === kinds.length ? 'any' : [first, ...others];
    };
    const toRollsOn = (
        slots: readonly string[],
        getWeaponRule: (slot: string) => SlotRule | undefined,
    ): RollsOnValue =>
        Object.fromEntries(
            slots.flatMap((slot) => {
                const rule = weaponSlots.has(slot) ? getWeaponRule(slot) : 'any';
                return rule === undefined ? [] : [[slot, rule]];
            }),
        );

    /** What was an edit of the slots, of the weapons or of both, as one of today. */
    const joinRules = (id: string, slots?: OldEntry, onWeapons?: OldEntry): Change => {
        const affix: AffixDef | undefined = base.affixes?.[id];
        const from = affix?.rollsOn ?? {};
        const chosen = slots ? (slots.change.to as string[]) : Object.keys(from);
        const to = toRollsOn(chosen, (slot) =>
            onWeapons ? toRule(onWeapons.change.to as OldWeapons) : (from[slot] ?? 'any'),
        );
        return { type: 'field', about: { type: 'affix', id }, field: 'rollsOn', from, to };
    };

    const upgradeAdded = ({ onWeapons, ...fields }: OldFields): OldFields => {
        const { 'weapon.tags': tags, ...rest } = fields;
        return {
            ...rest,
            ...(tags !== undefined && { tags }),
            ...(isListOfNames(rest.rollsOn) && {
                rollsOn: toRollsOn(rest.rollsOn, () => toRule((onWeapons ?? null) as OldWeapons)),
            }),
        };
    };

    /** The numbers that were in the line go on as they do in the game, and new ones are as typed. */
    const upgradeRewording = ({ to, ...change }: OldEntry['change']): unknown => {
        const { from, value, level, about } = change;
        if (typeof to !== 'string' || typeof from !== 'string') return change;
        if (typeof value !== 'number' || typeof level !== 'number') return change;
        const lines = base.affixes?.[about.id] ? listTemplatesOf(base, about.id, value, level) : [];
        const line = lines.find(({ text }) => getLineShape(text) === getLineShape(from));
        const before = listNumbers(line?.template ?? '', value);
        // Those of a line that the game no longer has, only by what they say.
        const sources = listNumbers(from, value).map(
            ({ text }, index) => before[index]?.source ?? (text === `${value}` ? '{value}' : text),
        );
        const texts = listNumbers(from, value).map(({ text }) => text);
        const used = new Set<number>();
        const text = mapNumbers(to, value, (number) => {
            const free = texts.findIndex((one, index) => one === number.text && !used.has(index));
            const at = free >= 0 ? free : texts.indexOf(number.text);
            used.add(at);
            return sources[at] ?? number.text;
        });
        return { ...change, text };
    };

    return (entries) => {
        const isField = (entry: unknown, field: string, id?: string): entry is OldEntry =>
            isEntry(entry) &&
            entry.change.type === 'field' &&
            entry.change.field === field &&
            (id === undefined || entry.change.about.id === id);
        const isOldSlots = (entry: unknown, id?: string): entry is OldEntry =>
            isField(entry, 'rollsOn', id) && isListOfNames(entry.change.to);
        const isOldWeapons = (entry: unknown, id?: string): entry is OldEntry =>
            isField(entry, 'onWeapons', id);
        const seen = new Set<string>();
        return entries.flatMap((entry): unknown[] => {
            if (isEntry(entry) && entry.change.type === 'text' && 'to' in entry.change)
                return [{ ...entry, change: upgradeRewording(entry.change) }];
            if (isEntry(entry) && entry.change.type === 'implicit' && !('on' in entry.change))
                return splitImplicit(entry.change).map((change) => ({ ...entry, change }));
            if (isField(entry, 'weapon.tags'))
                return [{ ...entry, change: { ...entry.change, field: 'tags' } }];
            if (isEntry(entry) && entry.change.type === 'add' && isRecord(entry.change.fields)) {
                const fields = upgradeAdded(entry.change.fields);
                return [{ ...entry, change: { ...entry.change, fields } }];
            }
            if (!isOldSlots(entry) && !isOldWeapons(entry)) return [entry];
            const { id } = entry.change.about;
            const slots = entries.find((one): one is OldEntry => isOldSlots(one, id));
            const onWeapons = entries.find((one): one is OldEntry => isOldWeapons(one, id));
            const change = joinRules(id, slots, onWeapons);
            const key = getChangeKey(change);
            if (seen.has(key)) return [];
            seen.add(key);
            const parts = [slots, onWeapons].filter((one) => one !== undefined);
            // Half of it sent isn't all of it sent.
            const sentIn = parts.every((one) => one.sentIn !== undefined)
                ? parts[0]?.sentIn
                : undefined;
            return [{ change, ...(sentIn !== undefined && { sentIn }) }];
        });
    };
}
