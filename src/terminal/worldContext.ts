import type { Content } from '../sim/content.ts';
import type { Simulation } from '../sim/simulation.ts';
import type { Actor, Vec2, World } from '../sim/world.ts';

/** What commands about the world can use. */
export interface WorldContext {
    readonly content: Content;
    readonly world: World;
    /** Whoever sent the command. */
    readonly player: Actor;
    /** Where on the ground they point. */
    readonly aim: Vec2;
    readonly simulation: Pick<Simulation, 'interventions' | 'changeKind'>;
    /** Starts a new world, with everyone back at the start. */
    reset: () => void;
    /** Tells them something before the command is done. */
    say: (line: string) => void;
    /** Switches what is being played. Missing where that isn't possible. */
    readonly builds?: BuildSwitch | undefined;
}

/** Plays another commit in place of this one. */
export interface BuildSwitch {
    /** The names it can be asked for, such as those of branches. */
    getNames(): Promise<readonly string[]>;
    /**
     * Gets a branch or commit ready, or the latest of what is being played if none is named, which takes a while, and then restarts the game with it.
     * Resolves just before that, with what it is called. Rejects with a `CommandError`, and the game
     * goes on, if it can't be played, or if it has no terminal, unless `anyway` is set.
     */
    switchTo(name: string | undefined, options: { anyway: boolean }): Promise<string>;
}
