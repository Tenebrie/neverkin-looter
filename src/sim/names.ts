/**
 * Content refers to other content by its key in `Content`. These are strings that say which record they
 * are a key of, so that a skill can't be given where a buff belongs. TypeScript takes any plain string for
 * one, and `contentNames.test.ts` checks that those written in content exist.
 */
type NameOf<Record extends 'skills' | 'buffs' | 'ties' | 'actors'> = string & {
    readonly nameOf?: Record;
};

export type SkillName = NameOf<'skills'>;
export type BuffName = NameOf<'buffs'>;
export type TieName = NameOf<'ties'>;
/** Of an actor or a class, which share their names. */
export type ActorKind = NameOf<'actors'>;
