import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import type { ActorDef, Content } from '../sim/api.ts';
import { content as game } from './gameContent.ts';

// Content refers to other content by name. A wrong one would rarely be an error: nobody ever has a buff
// that doesn't exist, so asking for its stacks is always 0.

const content: Content = game;
const { skills, buffs = {}, actors, classes = {}, ties = {} } = content;
const isBuff = (name: string) => name in buffs;
const isSkill = (name: string) => name in skills;

describe('code', () => {
    /** Methods that take a name, with or without someone before it, and what it is the name of. */
    const NAMED: Readonly<Record<string, (name: string) => boolean>> = {
        stacksOf: isBuff,
        give: isBuff,
        take: isBuff,
        tie: (name) => name in ties,
    };

    interface Mention {
        where: string;
        method: string;
        name: string;
    }

    /** Every name that a file passes to one of those methods as it is. */
    function findMentions(path: string): Mention[] {
        const source = ts.createSourceFile(
            path,
            readFileSync(path, 'utf8'),
            ts.ScriptTarget.Latest,
        );
        const found: Mention[] = [];
        const visit = (node: ts.Node): void => {
            if (ts.isCallExpression(node)) {
                const { expression, arguments: given } = node;
                const method = ts.isPropertyAccessExpression(expression)
                    ? expression.name.text
                    : ts.isIdentifier(expression)
                      ? expression.text
                      : '';
                const name = given.slice(0, 2).find(ts.isStringLiteral);
                const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
                const where = `${relative(import.meta.dirname, path)}:${line + 1}`;
                if (method in NAMED && name) found.push({ where, method, name: name.text });
            }
            ts.forEachChild(node, visit);
        };
        visit(source);
        return found;
    }

    const files = readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
        .map((file) => join(import.meta.dirname, file));
    const mentions = files.flatMap(findMentions);

    it('only names buffs and ties that there are', () => {
        // Or else this would pass by finding nothing.
        expect(mentions.length).toBeGreaterThan(100);
        expect(mentions.filter(({ method, name }) => !NAMED[method]?.(name))).toEqual([]);
    });
});

describe.each(Object.entries(skills))('the skill %s', (name, def) => {
    it('only names what there is', () => {
        const { followUp, variations = [], carries } = def;
        expect([...variations, ...(followUp ? [followUp.skill] : [])].filter(isSkill)).toHaveLength(
            variations.length + (followUp ? 1 : 0),
        );
        if (followUp) expect(buffs).toHaveProperty(followUp.buff);
        if (carries?.by === 'return')
            expect(buffs[carries.to]).toMatchObject({ remembersPlace: true });
    });

    it('is a variation of one skill at most, with which it shares its cooldown', () => {
        const listing = Object.values(skills).filter(({ variations }) =>
            variations?.includes(name),
        );
        expect(listing.length).toBeLessThanOrEqual(1);
    });
});

describe.each(Object.entries(buffs))('the buff %s', (_name, def) => {
    it('only names what there is, and casts what can go on without its user', () => {
        const { burstsInto, castsOnDeath, casts, shared = {} } = def;
        if (casts) expect(skills).toHaveProperty(casts.skill);
        for (const last of [burstsInto, castsOnDeath])
            if (last !== undefined) expect(skills[last]).toMatchObject({ outlivesUser: true });
        expect(Object.keys(shared).filter((name) => !isBuff(name))).toEqual([]);
    });
});

it.each(
    Object.entries<Pick<ActorDef, 'skills' | 'secondary' | 'dodge' | 'recall'>>({
        ...actors,
        ...classes,
    }),
)('%s only has skills that there are', (_kind, { skills: listed, secondary, dodge, recall }) => {
    const all = [...listed, secondary, dodge, recall].filter((name) => name !== undefined);
    expect(all.filter((name) => !isSkill(name))).toEqual([]);
});
