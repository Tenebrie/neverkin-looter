import type { Attention } from '../net/attention.ts';
import type { SkillChoice } from '../sim/skillChoice.ts';
import { applySkillChoice } from '../sim/skillChoice.ts';
import type { Connection, Message } from '../net/connection.ts';
import type { Meter } from '../net/meter.ts';
import type { Verdict } from '../sim/combat.ts';
import { isWithin } from '../sim/combat.ts';
import type { ClientMessage, NewCharacter, ServerMessage, SoundOpinion } from '../net/protocol.ts';
import type { Snapshot, TimedEvent } from '../net/snapshot.ts';
import { createSnapshotDecoder } from '../net/snapshot.ts';
import { TICK_RATE } from '../sim/config.ts';
import type { Content } from '../sim/content.ts';
import { getDamageTaken, getRadius } from '../sim/actorStats.ts';
import { defend } from '../sim/defences.ts';
import { controlActor } from '../sim/control.ts';
import type { SimEvent } from '../sim/events.ts';
import type { Ground } from '../sim/ground.ts';
import { createGroundSource } from '../sim/ground.ts';
import { getRiftBase } from '../sim/rift.ts';
import { setAccount } from '../sim/accounts.ts';
import { planItemAction } from '../sim/loot.ts';
import type { OnExecute } from '../sim/skills.ts';
import { changeItems } from '../sim/itemChange.ts';
import { findCarrier, followCarrier } from '../sim/carrying.ts';
import { findMount, followMount } from '../sim/riding.ts';
import { isDodging } from '../sim/skills.ts';
import type { Actor, ActorInput, Vec2, World } from '../sim/world.ts';
import { createForesight } from './foresight.ts';
import { createSkillPrediction } from './prediction.ts';
import { profiler } from './profiler/profiler.ts';
import type { Scene } from './timeline.ts';
import { createTimeline } from './timeline.ts';
import type { Pose } from './timing.ts';
import { interpolate } from './timing.ts';

/** How quickly a wrong prediction is blended away. */
const CORRECTION_SECONDS = 0.1;
/** Larger differences are teleports, such as respawning, and are shown at once. */
const TELEPORT_DISTANCE = 3;

/** After this long without a word from the server, what we do would most likely be lost. */
const MAX_SILENCE_TICKS = 2 * TICK_RATE;

const PING_TICKS = 60;
const REPORT_TICKS = 300;

/** Measures how the game feels, and regularly sends the results to the server. */
export interface Diagnostics {
    meter: Meter;
    /** Facts to include, such as the screen size. */
    describe: () => Record<string, unknown>;
}

export interface Session {
    /** The latest known state, with our own player predicted ahead of it. */
    readonly world: Pick<
        World,
        | 'tick'
        | 'actors'
        | 'plainEntities'
        | 'drops'
        | 'ties'
        | 'rift'
        | 'completedRiftLevel'
        | 'riftsClosed'
        | 'accounts'
        | 'handling'
    >;
    readonly playerId: number | undefined;
    /** Undefined until we have joined. */
    readonly player: Actor | undefined;
    /** True while everyone is in a menu. */
    readonly paused: boolean;
    /** How many times as fast as usual time passes. */
    readonly speed: number;
    /** True while the server doesn't answer. Our player stands still until it does. */
    readonly isWaiting: boolean;
    /** Where one can walk right now, as our prediction sees it. */
    readonly ground: Ground;
    setMenu(open: boolean): void;
    /** What there is to choose from, while we play no character yet and the server asks for one. */
    readonly choice: CharacterChoice | undefined;
    /** The id of the character that we play, if we chose one. */
    readonly character: string | undefined;
    /** Asks to play one of our characters. Without success, `choice` says why. */
    play(id: string): void;
    /** Asks for a new character, and to play it. */
    create(character: NewCharacter): void;
    /** Asks to delete one of our characters, for good. Without success, `choice` says why. */
    deleteCharacter(id: string): void;
    /** Asks to be another class. Only granted where the server gives everyone a character at once. */
    chooseClass(kind: string): void;
    /**
     * Tells the server about a problem. Resolves with the name it kept the report under, or null if
     * it didn't.
     */
    report(
        report: Omit<Extract<ClientMessage, { type: 'report' }>, 'type'>,
    ): Promise<string | null>;
    /** Tells the server what we think of a sound, for its log. */
    voteOnSound(sound: string, opinion: SoundOpinion): void;
    /** What the terminal can do here. Undefined if the server takes no commands. */
    readonly terminal:
        Pick<Extract<ServerMessage, { type: 'terminal' }>, 'game' | 'builds' | 'saves'> | undefined;
    /** Which of our browser's windows the server takes us for, once it is sure, see `identify`. */
    readonly window: number | undefined;
    /** Whether we go on with a character that was played before. */
    readonly isBack: boolean;
    /** Why nothing is saved at the moment, if so. */
    readonly saveProblem: string | undefined;
    /** Whether the server has said that it restarts with another build. */
    readonly isRestarting: boolean;
    /** Whether another tab goes on with our character instead. */
    readonly isReplaced: boolean;
    /**
     * Sends a line from the terminal. `aim` is where the pointer is, from our player. `onAnswer`
     * hears what it says, until it is `done`.
     */
    command(line: string, aim: Vec2, onAnswer: (answer: CommandAnswer) => void): void;
    /** Tells the server where the player's attention went, for their analytics. */
    tellAttention(attention: Attention): void;
    /** Acts for one tick. Call at the simulation rate. While paused, it only takes a choice of skills. */
    tick(input: ActorInput): void;
    /** What to show now. `amount` is how far we are into the next tick. */
    frame(elapsedSeconds: number, amount: number): Frame;
}

/** What the server says there is to choose from. Another object each time it says so. */
export type CharacterChoice = Omit<Extract<ServerMessage, { type: 'characters' }>, 'type'>;

/** A part of what a command says, see `ServerMessage`. */
export type CommandAnswer = Pick<
    Extract<ServerMessage, { type: 'answer' }>,
    'lines' | 'failed' | 'done'
>;

/**
 * The world as it is on screen, all of the same moment, which is a little in the past. What is drawn or heard comes
 * from here, or else it happens before whatever caused it. `Session.world` is the latest that we know, for acting.
 */
export interface Frame extends Scene {
    /** In ticks. Only meaningful compared with other frames. */
    time: number;
    actors: Actor[];
    /** Things to show starting now. */
    events: SimEvent[];
    /** What the actors are only coming to now, as the server has it, whether or not we showed it, see `takeArrivals`. */
    arrived: TimedEvent[];
}

type Incoming = Extract<SimEvent, { type: 'incoming' }>;

type Foreseeable = Extract<SimEvent, { type: 'skill' | 'hit' | 'heal' | 'explosion' }>;

const poseOf = ({ id, position, facing }: Pose): Pose => ({
    id,
    position: { ...position },
    facing,
});

/**
 * One player's view of a game on a server. Our own player acts immediately and is corrected if the
 * server disagrees. Everything else is shown slightly in the past.
 */
export function createSession(
    connection: Connection,
    content: Content,
    diagnostics?: Diagnostics,
): Session {
    const world: Session['world'] = {
        tick: 0,
        actors: [],
        plainEntities: [],
        drops: [],
        ties: [],
        rift: null,
    };
    const groundFor = createGroundSource(content);
    const decodeSnapshot = createSnapshotDecoder();
    const timeline = createTimeline();
    const measure = (name: string, value: number) => diagnostics?.meter.record(name, value);
    const prediction = createSkillPrediction(
        content,
        (event) => {
            ownEvents.push(event);
            foresight.note(event, seq);
            if (event.type === 'hit') measure('hitsPredicted', 1);
        },
        () => groundFor(world),
        () => world.handling,
    );
    let playerId: number | undefined;
    let player: Actor | undefined;
    let previousPose: Pose | undefined;
    let paused = true;
    let speed = 1;
    /** Ticks since the last snapshot. */
    let silence = 0;
    /** What our player chose while nothing could be sent. */
    let unsentChoice: SkillChoice | undefined;
    let inMenu = false;
    let seq = 0;
    /** Inputs the server hasn't confirmed yet. */
    let unconfirmed: { seq: number; input: ActorInput; sentAt: number }[] = [];
    let ownEvents: SimEvent[] = [];
    const foresight = createForesight();
    /** What we haven't foreseen so far, and the last input that the server had from us then. */
    const missed = new WeakMap<SimEvent, number>();
    /** Everyone else, as last shown. */
    let shownOthers: Actor[] = [];
    /** The tick they were shown at. */
    let saw: number | undefined;
    /** Attacks we have just seen land near us, and still have to judge. */
    let incoming: Incoming[] = [];
    /**
     * Hits on us that we already showed, because we judged them ourselves: as what, the input that tells the server,
     * and the evasion charges that they use, which it only knows of from then on.
     */
    const shownHits = new Map<number, { as: 'hit' | 'evade'; seq: number; used: number }>();
    /** The last input that the server had from us. */
    let acknowledged = 0;
    /**
     * Who picked us up, by what we have seen and the server may not know yet, and the input that tells it. From
     * then on the server says whether we are carried.
     */
    let picked: { by: number; seq: number } | undefined;
    /** How far from our player we draw it, to hide corrections. */
    const offset: Vec2 = { x: 0, y: 0 };
    /** Reports the server hasn't answered yet, in the order they were sent. */
    const reporting: ((name: string | null) => void)[] = [];
    let terminal: Session['terminal'];
    let isClosed = false;
    let isRestarting = false;
    let isReplaced = false;
    let window: number | undefined;
    let isBack = false;
    let choice: CharacterChoice | undefined;
    let character: string | undefined;
    let saveProblem: string | undefined;
    /** Commands that aren't done, by the ids they were sent with. */
    const commands = new Map<number, (answer: CommandAnswer) => void>();
    let nextCommandId = 1;

    /** Whether our own skills did this, so that we may have foreseen it. */
    const isOurs = (event: SimEvent): event is Foreseeable =>
        event.type === 'skill'
            ? event.actor === playerId
            : (event.type === 'hit' || event.type === 'heal' || event.type === 'explosion') &&
              event.source === playerId;

    const send = (message: ClientMessage) => connection.send(JSON.stringify(message));

    const act = (actor: Actor, input: ActorInput, onExecute: OnExecute) => {
        applySkillChoice(content, actor, input.skillChoice);
        if (actor.health <= 0) return;
        followCarrier(world.actors, actor);
        followMount(content, world.actors, actor);
        controlActor(actor, input, content, groundFor(world), onExecute);
        // As on the server, after moving.
        const plan = input.item && planItemAction(content, world, actor, input.item);
        if (!plan) return;
        changeItems(content, actor, () => (actor.inventory = plan.inventory));
        if (plan.account) setAccount(world, actor, plan.account);
        const { pickedUp } = plan;
        if (pickedUp !== undefined) world.drops = world.drops.filter(({ id }) => id !== pickedUp);
    };

    /** What a hit will do to us, after all that stands in its way, as far as we know. The server goes by its own. */
    const foreseeHit = (actor: Actor, hit: Incoming): { isEvaded: boolean } => {
        const { hitId, source, target, amount, damageType } = hit;
        if (hit.missed) {
            shownHits.set(hitId, { as: 'evade', seq: seq + 1, used: 0 });
            ownEvents.push({ type: 'evade', source, target, hitId, amount, missed: true });
            return { isEvaded: true };
        }
        const { spent = 0, recovered = 0 } = actor.evasion ?? {};
        let expected = spent;
        for (const hit of shownHits.values()) if (hit.seq > acknowledged) expected += hit.used;
        const struck = { ...actor, evasion: { spent: expected, recovered } };
        const taken = amount * getDamageTaken(content, actor);
        const defended = defend(content, world, struck, taken, { [damageType]: 1 });
        const { isEvaded, evaded, shielded, resisted } = defended;
        // It goes with the next input.
        const used = struck.evasion.spent - expected;
        shownHits.set(hitId, { as: isEvaded ? 'evade' : 'hit', seq: seq + 1, used });
        const about = { source, target, hitId };
        ownEvents.push(
            isEvaded
                ? { type: 'evade', ...about, amount: evaded }
                : {
                      ...{ type: 'hit', ...about, amount: defended.dealt, damageType },
                      ...(evaded > 0 && { evaded }),
                      ...(shielded > 0 && { shielded }),
                      ...(resisted > 0 && { resisted }),
                  },
        );
        return defended;
    };

    /** Says where we were when we saw attacks land, and shows those that touched us. */
    const judgeIncoming = (actor: Actor): Verdict[] => {
        const judged = incoming;
        incoming = [];
        if (actor.health <= 0) return [];
        return judged.map((hit) => {
            const { hitId, source, area, picksUp } = hit;
            const radius = getRadius(content, actor);
            const ground = groundFor(world);
            if (!isDodging(content, actor) && isWithin(ground, area, actor.position, radius)) {
                const { isEvaded } = foreseeHit(actor, hit);
                if (
                    picksUp &&
                    !isEvaded &&
                    actor.ridesOn === undefined &&
                    actor.carriedBy === undefined
                ) {
                    actor.carriedBy = source;
                    // With the next input goes what we judge now.
                    picked = { by: source, seq: seq + 1 };
                }
            }
            return { hitId, position: { ...actor.position } };
        });
    };

    /** Whether we showed this ourselves before the server told us, which it did after this input of ours. */
    const isShown = (event: SimEvent, ack: number): boolean => {
        if ((event.type === 'hit' || event.type === 'evade') && event.hitId !== undefined) {
            const shown = shownHits.get(event.hitId);
            shownHits.delete(event.hitId);
            // If a charge was back sooner or later than we thought, the server's is shown as well.
            if (shown) return shown.as === event.type;
        }
        if (event.type === 'telegraph' || event.type === 'cancel') return event.source === playerId;
        return isOurs(event) && foresight.confirm(event, ack);
    };

    const receive = (snapshot: Snapshot) => {
        world.tick = snapshot.tick;
        world.actors = snapshot.actors;
        world.plainEntities = snapshot.plainEntities;
        world.drops = snapshot.drops;
        world.ties = snapshot.ties ?? [];
        world.accounts = snapshot.accounts ?? {};
        paused = snapshot.paused;
        speed = snapshot.speed ?? 1;
        silence = 0;

        const isOwn = (id: number) => id === playerId;
        timeline.add(
            snapshot.tick,
            snapshot.actors.filter(({ id }) => !isOwn(id)),
            snapshot.events.map((one) =>
                isShown(one.event, snapshot.ack) ? { ...one, isShown: true as const } : one,
            ),
            {
                plainEntities: snapshot.plainEntities,
                drops: snapshot.drops,
                ties: snapshot.ties ?? [],
            },
        );

        for (const { event } of snapshot.events) if (isOurs(event)) missed.set(event, snapshot.ack);
        foresight.forget(snapshot.ack);
        acknowledged = snapshot.ack;

        const own = snapshot.actors.find(({ id }) => isOwn(id));
        if (!own) return;
        for (const { seq: sentSeq, sentAt } of unconfirmed) {
            if (sentSeq === snapshot.ack) measure('confirmMs', performance.now() - sentAt);
        }
        for (const { event } of snapshot.events) {
            if (event.type === 'hit' && isOwn(event.source)) measure('hitsConfirmed', 1);
        }
        unconfirmed = unconfirmed.filter((sent) => sent.seq > snapshot.ack);
        if (picked && snapshot.ack >= picked.seq) picked = undefined;
        if (picked) own.carriedBy ??= picked.by;
        followCarrier(world.actors, own);
        followMount(content, world.actors, own);
        for (const { input } of unconfirmed) act(own, input, () => {});
        applySkillChoice(content, own, unsentChoice);

        if (player && previousPose) {
            const x = own.position.x - player.position.x;
            const y = own.position.y - player.position.y;
            if (Math.hypot(x, y) > 0.001) measure('correction', Math.hypot(x, y));
            previousPose.position.x += x;
            previousPose.position.y += y;
            offset.x -= x;
            offset.y -= y;
            // Also a short way, if that was no walk.
            const isTaken = snapshot.events.some(
                ({ event }) => event.type === 'travel' && isOwn(event.actor),
            );
            if (isTaken || Math.hypot(offset.x, offset.y) > TELEPORT_DISTANCE)
                offset.x = offset.y = 0;
        } else {
            previousPose = poseOf(own);
        }
        player = own;
    };

    const hear = (data: Message) => {
        if (typeof data !== 'string') {
            receive(decodeSnapshot(data));
            return;
        }
        const message = JSON.parse(data) as ServerMessage;
        if (message.type === 'pong') {
            measure('pingMs', performance.now() - message.at);
            return;
        }
        if (message.type === 'rift') {
            world.rift = message.rift;
            return;
        }
        if (message.type === 'riftStatus') {
            if (!world.rift) return;
            world.rift = { ...getRiftBase(world.rift), ...message.status };
            return;
        }
        if (message.type === 'completedRiftLevel') {
            world.completedRiftLevel = message.level;
            return;
        }
        if (message.type === 'riftsClosed') {
            world.riftsClosed = message.count;
            return;
        }
        if (message.type === 'handling') {
            world.handling = message.handling;
            return;
        }
        if (message.type === 'reportSaved') {
            reporting.shift()?.(message.name);
            return;
        }
        if (message.type === 'terminal') {
            terminal = { ...terminal, ...message };
            return;
        }
        if (message.type === 'answer') {
            const { id, ...answer } = message;
            commands.get(id)?.(answer);
            if (answer.done) commands.delete(id);
            return;
        }
        if (message.type === 'restarting') {
            isRestarting = true;
            return;
        }
        if (message.type === 'replaced') {
            isReplaced = true;
            return;
        }
        if (message.type === 'saveProblem') {
            saveProblem = message.text ?? undefined;
            return;
        }
        if (message.type === 'window') {
            window = message.number;
            return;
        }
        if (message.type === 'characters') {
            choice = message;
            return;
        }
        ({ playerId, character, isBack = false } = message);
        choice = undefined;
        if (inMenu) send({ type: 'menu', open: true });
    };
    connection.onMessage((data) => profiler.time('messages', () => hear(data)));
    connection.onClose(() => {
        const lines = ['The connection was lost before it was done'];
        for (const onAnswer of commands.values()) onAnswer({ lines, failed: true, done: true });
        commands.clear();
        isClosed = true;
        for (const onSaved of reporting.splice(0)) onSaved(null);
    });

    return {
        world,
        get playerId() {
            return playerId;
        },
        get player() {
            return player;
        },
        get speed() {
            return speed;
        },
        get paused() {
            return paused;
        },
        get isWaiting() {
            return silence > MAX_SILENCE_TICKS;
        },
        get ground() {
            return groundFor(world);
        },

        get terminal() {
            return terminal;
        },
        get window() {
            return window;
        },
        get choice() {
            return choice;
        },
        get character() {
            return character;
        },
        get isBack() {
            return isBack;
        },
        get saveProblem() {
            return saveProblem;
        },
        get isRestarting() {
            return isRestarting;
        },
        get isReplaced() {
            return isReplaced;
        },

        command(line, aim, onAnswer) {
            const id = nextCommandId++;
            commands.set(id, onAnswer);
            send({ type: 'command', id, line, aim });
        },

        setMenu(open) {
            inMenu = open;
            if (playerId !== undefined) send({ type: 'menu', open });
        },

        play: (id) => send({ type: 'play', id }),
        deleteCharacter: (id) => send({ type: 'delete', id }),
        create: (wanted) => send({ type: 'create', character: wanted }),
        chooseClass: (kind) => send({ type: 'class', kind }),
        tellAttention: (attention) => send({ type: 'attention', attention }),
        voteOnSound: (sound, opinion) => send({ type: 'soundVote', sound, ...opinion }),

        report(report) {
            if (isClosed) return Promise.resolve(null);
            send({ type: 'report', ...report });
            return new Promise((resolve) => reporting.push(resolve));
        },

        tick(wanted) {
            unsentChoice = wanted.skillChoice ?? unsentChoice;
            if (!player) return;
            if (paused) {
                // It shows at once. It goes with the next input as well, in case the server has gone on by now.
                applySkillChoice(content, player, wanted.skillChoice);
                if (wanted.skillChoice) send({ type: 'skills', choice: wanted.skillChoice });
                return;
            }
            silence++;
            if (silence > MAX_SILENCE_TICKS) {
                // Only by sending something do we find out that a connection is gone.
                if (silence % PING_TICKS === 0) send({ type: 'ping', at: performance.now() });
                previousPose = poseOf(player);
                return;
            }
            const input: ActorInput = {
                ...{ ...wanted, heard: world.tick },
                ...(unsentChoice && { skillChoice: unsentChoice }),
            };
            unsentChoice = undefined;
            const actor = player;
            previousPose = poseOf(actor);
            prediction.tick(actor, shownOthers);
            act(actor, input, (action, ticksLate) => prediction.start(actor, action, ticksLate));
            const verdicts = judgeIncoming(actor);
            seq++;
            unconfirmed.push({ seq, input, sentAt: performance.now() });
            const report = {
                ...input,
                ...(saw !== undefined && { saw }),
                ...(verdicts.length > 0 && { verdicts }),
            };
            send({ type: 'input', seq, input: report });

            if (!diagnostics) return;
            measure('delayTicks', timeline.delay);
            if (seq % PING_TICKS === 0) send({ type: 'ping', at: performance.now() });
            if (seq % REPORT_TICKS === 0) {
                send({
                    type: 'stats',
                    stats: { ...diagnostics.describe(), ...diagnostics.meter.take() },
                });
            }
        },

        frame(elapsedSeconds, amount) {
            const time = timeline.advance(elapsedSeconds * TICK_RATE);
            shownOthers = timeline.actorsAt(time);
            saw = timeline.seenAt(time);
            const actors = [...shownOthers];
            const events = [...ownEvents];
            const arrived = timeline.takeArrivals(time);
            for (const { event, isShown: isOld } of timeline.takeEvents(time)) {
                if (isOld) continue;
                if (event.type === 'incoming') {
                    if (event.target === playerId) incoming.push(event);
                    continue;
                }
                // Without lag, the server may be a tick ahead of us.
                const ack = missed.get(event);
                if (ack !== undefined && foresight.confirm(event, ack)) continue;
                events.push(event);
            }
            ownEvents = [];

            const remaining = Math.exp(-elapsedSeconds / CORRECTION_SECONDS);
            offset.x *= remaining;
            offset.y *= remaining;
            if (player && previousPose) {
                for (const own of interpolate([previousPose], [player], amount)) {
                    const position = { x: own.position.x + offset.x, y: own.position.y + offset.y };
                    const action = own.action && {
                        ...own.action,
                        elapsed: Math.max(0, own.action.elapsed - (1 - amount)),
                    };
                    actors.push({ ...own, position, action });
                }
            }
            // On screen, those who are carried are where their carrier is, and then riders where their mount is, which
            // for ours or on ours is another moment.
            for (const findBearer of [findCarrier, findMount])
                for (const [index, actor] of actors.entries()) {
                    const bearer = findBearer(actors, actor);
                    if (!bearer) continue;
                    actors[index] = { ...actor, position: { ...bearer.position } };
                    if (!player || actor.id !== playerId) continue;
                    // From there on, once they are on their own feet.
                    offset.x = bearer.position.x - player.position.x;
                    offset.y = bearer.position.y - player.position.y;
                }
            const { plainEntities, drops, ties } = timeline.scene;
            // What we have just picked up is gone at once.
            const left = new Set(world.drops.map(({ id }) => id));
            return {
                ...{ time, actors, events, arrived, plainEntities, ties },
                drops: drops.filter(({ id }) => left.has(id)),
            };
        },
    };
}
