import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { SwitchReply, SwitchRequest } from './buildSwitch.ts';
import { createBuildSwitch } from './buildSwitch.ts';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function setup() {
    const sent: SwitchRequest[] = [];
    let reply: (message: SwitchReply) => void = () => {};
    const announce = vi.fn();
    const channel = {
        send: (message: SwitchRequest) => void sent.push(message),
        onMessage: (handler: typeof reply) => (reply = handler),
    };
    const builds = createBuildSwitch(channel, announce);
    return { sent, announce, builds, reply: (message: SwitchReply) => reply(message) };
}

it('restarts once a build is ready and everyone knows', async () => {
    const { sent, announce, builds, reply } = setup();
    const list = builds.list();
    const switched = builds.switchTo('main', { anyway: false });
    expect(sent).toEqual([
        { type: 'listBuilds', id: 1 },
        { type: 'prepareBuild', id: 2, name: 'main', anyway: false },
    ]);
    reply({ id: 2, ready: 'abc First' });
    reply({ id: 1, names: ['main'] });
    expect(await switched).toBe('abc First');
    expect(await list).toEqual([{ name: 'main' }]);
    const dated = [{ name: 'main', committedAt: 5 }];
    const next = builds.list();
    reply({ id: 3, names: ['main'], builds: dated });
    expect(await next).toEqual(dated);
    sent.pop();
    expect(announce).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(announce).toHaveBeenCalledOnce();
    expect(sent).toHaveLength(2);
    vi.advanceTimersByTime(1000);
    expect(sent.at(-1)).toEqual({ type: 'restart' });
});

it('goes on as before if there is no build', async () => {
    const { sent, announce, builds, reply } = setup();
    const switched = builds.switchTo('broken', { anyway: false });
    reply({ id: 1, failed: "It doesn't build" });
    await expect(switched).rejects.toThrow("It doesn't build");
    vi.advanceTimersByTime(1000);
    expect(announce).not.toHaveBeenCalled();
    expect(sent).toHaveLength(1);
});

it('asks for the latest of what is being played by leaving out the name', () => {
    const { sent, builds } = setup();
    void builds.switchTo(undefined, { anyway: false });
    expect(sent).toEqual([{ type: 'prepareBuild', id: 1, anyway: false }]);
});
