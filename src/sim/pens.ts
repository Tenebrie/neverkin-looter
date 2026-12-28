import type { Content } from './content.ts';
import { isPlayer } from './content.ts';
import type { Entity } from './entities.ts';
import { isInRect, removeEntities } from './entities.ts';
import type { GroundRect } from './models.ts';
import type { PlacedMonster } from './rift.ts';
import type { Actor, Vec2, World } from './world.ts';

// Packs that always come back, for trying fights out, see `Rift.training`. One rests in its pen until somebody hits any
// of it, comes back as soon as the last of it is dead, and starts over once no player is left in there.

/** Where one of these packs lives. Its members know it by its place in the list, see `Actor.pen`. */
export interface Pen {
    /** What stands above its gate. */
    readonly name: string;
    /** What lives there, for `TrainingDef.rollPack`. */
    readonly pack: string;
    /** Whoever is on it is with the pack, which never leaves it. */
    readonly area: GroundRect;
    /** The middle of the side where one walks in. */
    readonly gate: Readonly<Vec2>;
}

type PennedWorld = Pick<World, 'rift'>;

export const isInPen = ({ area }: Pick<Pen, 'area'>, { x, y }: Readonly<Vec2>): boolean =>
    isInRect({ ...area, at: { x: 0, y: 0 } }, x - area.at.x, y - area.at.y);

const getPen = ({ rift }: PennedWorld, { pen }: Pick<Actor, 'pen'>): Pen | undefined =>
    pen === undefined ? undefined : rift?.training?.pens[pen];

/** Whether someone may go for an opponent: always, unless they live in a pen and the other isn't in there. */
export function mayGoFor(world: PennedWorld, actor: Actor, { position }: Actor): boolean {
    const pen = getPen(world, actor);
    return !pen || isInPen(pen, position);
}

/** The closest place to this one in a pen, for a body of this radius. */
function keepIn({ area: { at, width, depth } }: Pen, { x, y }: Vec2, radius: number): Vec2 {
    const [across, along] = [width / 2 - radius, depth / 2 - radius];
    return {
        x: Math.min(at.x + across, Math.max(at.x - across, x)),
        y: Math.min(at.y + along, Math.max(at.y - along, y)),
    };
}

export function createPens(
    content: Content,
    world: World,
    {
        roll,
        place,
        radiusOf,
        removeActor,
        stopSkills,
    }: {
        /** Makes the pack of a pen, `last` being the one that was there before. */
        roll: (pen: Pen, last: readonly PlacedMonster[] | undefined) => readonly PlacedMonster[];
        /** Puts a whole pack in the world, asleep. */
        place: (pack: readonly PlacedMonster[]) => void;
        radiusOf: (actor: Actor) => number;
        removeActor: (id: number) => void;
        /** Ends every skill of these, also what they have left behind. */
        stopSkills: (isMeant: (user: Actor) => boolean) => void;
    },
) {
    /** Who lives in each now, which is rolled anew after a restart. */
    const packs = new WeakMap<Pen, readonly PlacedMonster[]>();
    /** The pens in which someone was hit since the last tick, who may be dead by now. */
    let struck = new Set<number>();

    const listPens = () => world.rift?.training?.pens ?? [];
    const empty = (index: number) => {
        for (const { id, pen } of world.actors) if (pen === index) removeActor(id);
    };
    const settle = (index: number, pen: Pen, pack: readonly PlacedMonster[]) => {
        empty(index);
        packs.set(pen, pack);
        // Whoever comes back knows nothing of the last blow.
        struck.delete(index);
        place(pack.map((monster) => ({ ...monster, pen: index })));
    };

    return {
        /** Puts a new pack in every pen. */
        fill(): void {
            stopSkills(({ pen }) => pen !== undefined);
            for (const [index, pen] of listPens().entries())
                settle(index, pen, roll(pen, undefined));
        },

        /** Call when someone is hit or dies. */
        note({ pen }: Actor): void {
            if (pen !== undefined) struck.add(pen);
        },

        /** The pens whose packs have to wake, each only once. */
        takeStruck(): ReadonlySet<number> {
            const taken = struck;
            struck = new Set();
            return taken;
        },

        /** Call once per tick, before the dead are removed. */
        update(): void {
            const pens = listPens();
            if (pens.length === 0) return;
            const players = world.actors.filter((actor) => isPlayer(content, actor));
            const left = new Set<number>();
            for (const [index, pen] of pens.entries()) {
                if (!players.some(({ position }) => isInPen(pen, position))) left.add(index);
                const living = world.actors.filter((one) => one.pen === index && one.health > 0);
                if (living.length === 0) settle(index, pen, roll(pen, packs.get(pen)));
                else if (left.has(index) && living.some(({ asleep }) => !asleep))
                    settle(index, pen, packs.get(pen) ?? roll(pen, undefined));
                else
                    for (const actor of living)
                        actor.position = keepIn(pen, actor.position, radiusOf(actor));
            }
            // Whatever a pack has left behind goes with whoever it was meant for.
            stopSkills(({ pen }) => pen !== undefined && left.has(pen));
            const isLeft = ({ position }: Entity) =>
                pens.some((pen, index) => left.has(index) && isInPen(pen, position));
            if (world.plainEntities.some(isLeft)) removeEntities(world, isLeft);
        },
    };
}
