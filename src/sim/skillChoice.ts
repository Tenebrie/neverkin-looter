import type { ActorDef, Content } from './content.ts';
import { getActorDef } from './content.ts';
import { getFormName } from './forms.ts';
import type { SkillName } from './names.ts';
import type { SkillSlot } from './world.ts';
import type { Wielder } from './wornAffixes.ts';

// Which of their class's skills a player has in which slot. Until they change anything, it is what the
// class lists, so whatever a class gets later shows up for them. In another form, they have what that lists, and
// what they chose waits until they are themselves again.

/** The slots that players fill themselves, which are those with a button on the bar. */
export const OPEN_SLOTS = [0, 'secondary', 1, 3, 2, 'dodge', 4] as const satisfies SkillSlot[];
export type OpenSlot = (typeof OPEN_SLOTS)[number];

/** The skill in each slot. One that is missing is empty, and no skill is in two of them. */
export type SkillChoice = Readonly<Partial<Record<OpenSlot, SkillName>>>;

export const isOpenSlot = (slot: SkillSlot): slot is OpenSlot =>
    (OPEN_SLOTS as readonly SkillSlot[]).includes(slot);

/** Every skill that someone can put in a slot, each once, whichever variation they would get. */
export function listChoosableSkills(content: Content, actor: Wielder): SkillName[] {
    const { skills, secondary, dodge, otherDodges = [] } = getActorDef(content, actor);
    const all = [...skills, secondary, dodge, ...otherDodges];
    return [...new Set(all)].filter((skill) => skill !== undefined);
}

/**
 * What is left of a choice once everything is gone that its owner can't have, such as twice the same. In place of a
 * dodge that they don't have, they get their body's, so that nobody is left without one.
 */
export function fitSkillChoice(
    content: Content,
    actor: Wielder,
    choice: Readonly<Record<string, SkillName>>,
): SkillChoice {
    const left = new Set(listChoosableSkills(content, actor));
    const { dodge } = getActorDef(content, actor);
    const isLost = choice.dodge !== undefined && !left.has(choice.dodge);
    const fitting = isLost && dodge !== undefined ? { ...choice, dodge } : choice;
    return Object.fromEntries(
        OPEN_SLOTS.flatMap((slot) => {
            const skill = Object.hasOwn(fitting, slot) ? fitting[slot] : undefined;
            return skill !== undefined && left.delete(skill) ? [[slot, skill]] : [];
        }),
    );
}

/**
 * Gives someone what they chose, dead or alive. A choice from skills of which they have none is for a class that
 * they no longer are, so it changes nothing.
 */
export function applySkillChoice(
    content: Content,
    actor: Wielder,
    choice: SkillChoice | undefined,
): void {
    if (!choice || getFormName(content, actor) !== undefined) return;
    const has = listChoosableSkills(content, actor);
    const chosen = Object.values(choice);
    if (chosen.length > 0 && !chosen.some((skill) => has.includes(skill))) return;
    actor.chosenSkills = fitSkillChoice(content, actor, choice);
}

/** What the definition of an actor lists for each slot. */
const listUsualSkills = (def: ActorDef): SkillChoice =>
    Object.fromEntries(
        OPEN_SLOTS.flatMap((slot) => {
            const skill = typeof slot === 'number' ? def.skills[slot] : def[slot];
            return skill === undefined ? [] : [[slot, skill]];
        }),
    );

/**
 * What came of each choice, as the skill bar asks for it many times a frame. By all that it depends on: the definition, which is
 * another for another class, body or form, and the choice, which is replaced and never changed. What is usual is
 * kept under the definition itself.
 */
const fitted = new WeakMap<ActorDef, WeakMap<ActorDef | SkillChoice, SkillChoice>>();

/** What someone has in their slots now. It is the same object for as long as nothing changes. */
export function getSkillChoice(content: Content, actor: Wielder): SkillChoice {
    const def = getActorDef(content, actor);
    const isThemselves = getFormName(content, actor) === undefined;
    const chosen = isThemselves ? actor.chosenSkills : undefined;
    const byChoice = fitted.get(def) ?? new WeakMap<ActorDef | SkillChoice, SkillChoice>();
    fitted.set(def, byChoice);
    const known = byChoice.get(chosen ?? def);
    if (known) return known;
    const choice = chosen ? fitSkillChoice(content, actor, chosen) : listUsualSkills(def);
    // Many share it, so nobody may change it.
    byChoice.set(chosen ?? def, Object.freeze(choice));
    return choice;
}

/** Puts a skill in a slot. If it was in another one, what it takes the place of goes there. */
export function placeSkill(choice: SkillChoice, skill: SkillName, slot: OpenSlot): SkillChoice {
    const from = OPEN_SLOTS.find((other) => choice[other] === skill);
    const before = choice[slot];
    const next = { ...choice };
    if (from !== undefined) delete next[from];
    if (from !== undefined && from !== slot && before !== undefined) next[from] = before;
    return { ...next, [slot]: skill };
}

export function clearSlot(choice: SkillChoice, slot: OpenSlot): SkillChoice {
    const next = { ...choice };
    delete next[slot];
    return next;
}
