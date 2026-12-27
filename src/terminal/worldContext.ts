import type { Branch } from './branches.ts';
import type { Content } from '../sim/content.ts';
import type { Simulation } from '../sim/simulation.ts';
import type { Actor, Vec2, World } from '../sim/world.ts';

/** What commands about the game as a whole can use, which also work while choosing a character. */
export interface GameContext {
    /**
     * Starts a new world, with everyone back at the start. Returns the name of the copy that was kept
     * of the last, unless nothing is saved.
     */
    reset: () => string | undefined;
    readonly savedGames: SavedGames;
    /** Tells whoever sent the command something before it is done. */
    say: (line: string) => void;
    /** Switches what is being played. Missing where that isn't possible. */
    readonly builds?: BuildSwitch | undefined;
}

/** What commands about the world can use, for which one has to be in it. */
export interface WorldContext extends GameContext {
    readonly content: Content;
    readonly world: World;
    /** Whoever sent the command. */
    readonly player: Actor;
    /** Where on the ground they point. */
    readonly aim: Vec2;
    readonly simulation: Pick<Simulation, 'interventions' | 'changeKind'>;
    /** Makes time pass faster or slower for everyone. 1 is as usual. */
    setSpeed: (speed: number) => void;
    /** Records how they play from now on, or no longer. Returns the file. Missing where that isn't possible. */
    readonly record?: ((isWanted: boolean) => string) | undefined;
}

/** Copies of the game. All of these throw a `CommandError` where nothing is saved. */
export interface SavedGames {
    getNames(): readonly string[];
    /** Keeps a copy under a name, in place of another of that name only if `replace` is set. */
    save(name: string, options: { replace: boolean }): void;
    /**
     * Goes back to a copy, for everyone. Returns the name of the copy of what it replaced, and where
     * the file is now if this version couldn't use it, and so didn't save until now.
     */
    load(name: string): { copy: string; aside?: string };
}

/** Plays another commit in place of this one. */
export interface BuildSwitch {
    /** What it can be asked for, such as branches, the latest first. */
    list(): Promise<readonly Branch[]>;
    /**
     * Gets a branch or commit ready, or the latest of what is being played if none is named, which takes a while, and then restarts the game with it.
     * Resolves just before that, with what it is called. Rejects with a `CommandError`, and the game
     * goes on, if it can't be played, or if it has no terminal, unless `anyway` is set.
     */
    switchTo(name: string | undefined, options: { anyway: boolean }): Promise<string>;
}
