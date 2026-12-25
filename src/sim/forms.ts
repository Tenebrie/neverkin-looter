import type { ActorDef, Content, FormDef } from './content.ts';
import type { Inventory } from './inventory.ts';
import { getItemDef } from './items.ts';
import type { Actor } from './world.ts';

// Someone can be something else for a while, with another body, model and skills. What makes them so is all there
// is to know about it: nothing remembers that they changed, so they are themselves again as soon as it is gone.
// So far that is an item they wear, see `ItemDef.turnsInto`. `getActorDef` goes by it, and so everything does.

/** What someone wears is replaced, never changed. */
const byWorn = new WeakMap<Content, WeakMap<Inventory['worn'], string | null>>();

/** What someone is instead of themselves now, as a key into `Content.forms`. */
export function getFormName(
    content: Content,
    { inventory }: Pick<Actor, 'inventory'>,
): string | undefined {
    if (!content.forms || !inventory) return undefined;
    const { worn } = inventory;
    const cache = byWorn.get(content) ?? new WeakMap<Inventory['worn'], string | null>();
    byWorn.set(content, cache);
    let form = cache.get(worn);
    if (form === undefined) {
        const forms = Object.values(worn).map(({ kind }) => getItemDef(content, kind).turnsInto);
        form = forms.find((one) => one !== undefined) ?? null;
        cache.set(worn, form);
    }
    return form ?? undefined;
}

/** The name of the body that someone is in now: of their form, or else their own. */
export const getBodyName = (
    content: Content,
    actor: Pick<Actor, 'body' | 'inventory'>,
): string | undefined => getFormName(content, actor) ?? actor.body;

const transformed = new WeakMap<ActorDef, WeakMap<FormDef, ActorDef>>();

/** What someone is in a form. What isn't about their body or their skills stays theirs. */
export function transform(own: ActorDef, form: FormDef): ActorDef {
    const known = transformed.get(own)?.get(form);
    if (known) return known;
    const { skills, secondary, dodge, recall, opensAt } = form;
    const { name, radius, moveSpeed, acceleration, braking, maxHealth, model } = form;
    const def: ActorDef = {
        ...own,
        ...{ name, body: form, radius, moveSpeed, acceleration, maxHealth, skills },
        model: { ...model, ...(own.model?.light && { light: own.model.light }) },
    };
    // Whatever the form leaves out, it doesn't have.
    const others = { secondary, dodge, recall, opensAt, braking };
    for (const key of Object.keys(others) as (keyof typeof others)[]) delete def[key];
    Object.assign(
        def,
        Object.fromEntries(Object.entries(others).filter(([, value]) => value !== undefined)),
    );
    const byForm = transformed.get(own) ?? new WeakMap<FormDef, ActorDef>();
    transformed.set(own, byForm);
    byForm.set(form, def);
    return def;
}
