import type { SkillName } from './names.ts';
import type { Content } from './content.ts';
import { getSkillDef } from './content.ts';

/** A skill and those that can take its place, see `SkillDef.variations`. */
export const getVariations = (content: Content, skill: SkillName): readonly string[] => [
    skill,
    ...(getSkillDef(content, skill).variations ?? []),
];

const listedBy = new WeakMap<Content['skills'], Map<string, string>>();
const pressedAs = new WeakMap<Content['skills'], Map<string, string>>();

/** The skill whose variation this is, or itself. */
export function getListedOf({ skills }: Pick<Content, 'skills'>, skill: SkillName): string {
    const known =
        listedBy.get(skills) ??
        new Map(
            Object.entries(skills).flatMap(([listed, { variations = [] }]) =>
                variations.map((variation) => [variation, listed] as const),
            ),
        );
    listedBy.set(skills, known);
    return known.get(skill) ?? skill;
}

/** The same, also for a follow-up of it or of its variations. */
export function getPressedAs(content: Content, skill: SkillName): string {
    const { skills } = content;
    const known =
        pressedAs.get(skills) ??
        new Map(
            Object.entries(skills).flatMap(([name, { followUp }]) =>
                followUp ? [[followUp.skill, getListedOf(content, name)] as const] : [],
            ),
        );
    pressedAs.set(skills, known);
    return known.get(skill) ?? getListedOf(content, skill);
}
