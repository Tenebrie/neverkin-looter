import { expect, it } from 'vitest';
import { content } from './gameContent.ts';

const { skills, buffs, items, glossary } = content;

it.each(
    Object.entries({ skills, buffs, items, glossary }).flatMap(([what, defs]) =>
        Object.entries(defs).flatMap(([name, def]: [string, { icon?: string }]) =>
            def.icon === undefined ? [] : [[what, name, def.icon] as const],
        ),
    ),
)('the icon of %s %s is an SVG path', (_what, _name, icon) => {
    expect(icon).toMatch(/^M[\sMLHVCSQTAZ\d.,-]+$/i);
});
