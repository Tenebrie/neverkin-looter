import type { Connection } from '../../src/net/connection.ts';
import type { ClientMessage, ServerMessage } from '../../src/net/protocol.ts';
import type { Snapshot } from '../../src/net/snapshot.ts';
import { createSnapshotDecoder } from '../../src/net/snapshot.ts';
import type { Game } from '../../src/server/game.ts';
import type { Account } from '../../src/sim/accounts.ts';
import type { ItemAction } from '../../src/sim/inventory.ts';
import type { Item } from '../../src/sim/items.ts';
import type { Actor } from '../../src/sim/world.ts';

/** Someone who plays a new character of the class `mage`, or one that they have. */
export function play(game: Game, key: string, character?: string) {
    let receive: (data: string) => void = () => {};
    let onClose = () => {};
    let playerId: number | undefined;
    let id = '';
    let seen: Snapshot | undefined;
    const decode = createSnapshotDecoder();
    const connection: Connection = {
        send(data) {
            if (typeof data !== 'string') {
                seen = decode(data);
                return;
            }
            const message = JSON.parse(data) as ServerMessage;
            if (message.type === 'welcome') ({ playerId, character: id = '' } = message);
        },
        close: () => onClose(),
        onMessage: (handler) => (receive = handler),
        onClose: (handler) => (onClose = handler),
    };
    game.join(connection, key);
    const send = (message: ClientMessage) => receive(JSON.stringify(message));
    const fresh = { name: 'Wren', class: 'mage', body: 'small', gender: 'nonbinary' } as const;
    send(
        character === undefined
            ? { type: 'create', character: fresh }
            : { type: 'play', id: character },
    );
    const getActor = (): Actor => {
        const actor = game.world.actors.find((other) => other.id === playerId);
        if (!actor) throw new Error('No actor');
        return actor;
    };
    let seq = 0;
    return {
        character: id,
        getActor,
        /** What the client was told that anyone has in the town. */
        getSeen: () => Object.values(seen?.accounts ?? {}),
        ask(item: ItemAction) {
            const input = { move: { x: 0, y: 0 }, aim: { x: 1, y: 1 }, item };
            send({ type: 'input', seq: ++seq, input });
        },
        async act(item: ItemAction) {
            this.ask(item);
            for (let ticks = 0; ticks < 4; ticks++) await game.tick();
        },
        /** Puts something new in the bag, and returns its id. */
        give(kind: string, rolled: Partial<Item> = {}): number {
            const item = { ...rolled, id: game.world.nextId++, kind };
            const { bag = [], worn = {} } = getActor().inventory ?? {};
            const at = { x: 0, y: bag.length, turns: 0 } as const;
            getActor().inventory = { worn, bag: [...bag, { item, ...at }] };
            return item.id;
        },
        getBag: () => getActor().inventory?.bag.map(({ item }) => item.kind) ?? [],
        getLocker: () =>
            game.world.accounts?.[getActor().account ?? -1]?.locker.map(({ item }) => item.kind) ??
            [],
        getAccount(): Account {
            const account = game.world.accounts?.[getActor().account ?? -1];
            if (!account) throw new Error('No account');
            return account;
        },
        leave: () => onClose(),
    };
}
