import type { Branch } from '../terminal/branches.ts';
import { CommandError } from '../terminal/commandError.ts';
import type { BuildSwitch } from '../terminal/worldContext.ts';

// `npm run play` runs the server as a child, and the two talk through Node's own messages. The
// child asks, because only its parent can replace it.

/** What the server asks of `scripts/play.mjs`. */
export type SwitchRequest =
    | { type: 'listBuilds'; id: number }
    /** Get a branch or commit ready, or without a name the latest of what is being played. */
    | { type: 'prepareBuild'; id: number; name?: string; anyway: boolean }
    /** Everyone knows, so replace this server with what was prepared. */
    | { type: 'restart' };

/** What it answers, by the id of the request. */
export type SwitchReply =
    // `names` alone is from a `play` that was started before it knew about `builds`, and stays for
    // servers from before that.
    | { id: number; names: readonly string[]; builds?: readonly Branch[] }
    | { id: number; ready: string }
    | { id: number; failed: string };

/** The end of a channel to another process, such as `process` in a child that has one. */
interface Channel {
    send(message: SwitchRequest): void;
    onMessage(handler: (reply: SwitchReply) => void): void;
}

/** How long everyone has to hear that the server restarts. */
const FAREWELL_MS = 200;

/** `announce` tells the players, once a build is ready and before this server is replaced. */
export function createBuildSwitch(channel: Channel, announce: () => void): BuildSwitch {
    const waiting = new Map<number, (reply: SwitchReply) => void>();
    let nextId = 1;
    channel.onMessage((reply) => {
        waiting.get(reply.id)?.(reply);
        waiting.delete(reply.id);
    });
    const ask = async (create: (id: number) => SwitchRequest): Promise<SwitchReply> => {
        const id = nextId++;
        const answered = new Promise<SwitchReply>((resolve) => waiting.set(id, resolve));
        channel.send(create(id));
        const reply = await answered;
        if ('failed' in reply) throw new CommandError(reply.failed);
        return reply;
    };
    return {
        async list() {
            const reply = await ask((id) => ({ type: 'listBuilds', id }));
            if (!('names' in reply)) return [];
            return reply.builds ?? reply.names.map((name) => ({ name }));
        },
        async switchTo(name, { anyway }) {
            const reply = await ask((id) => ({
                type: 'prepareBuild',
                ...{ id, anyway, ...(name !== undefined && { name }) },
            }));
            // After whoever asked has their answer.
            setTimeout(announce, 0);
            setTimeout(() => channel.send({ type: 'restart' }), FAREWELL_MS);
            return 'ready' in reply ? reply.ready : 'it';
        },
    };
}
