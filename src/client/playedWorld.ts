import type { Content } from '../sim/content.ts';
import { getEntityDef } from '../sim/entities.ts';
import type { ItemAction } from '../sim/inventory.ts';
import { findRollEnd } from '../sim/movement.ts';
import type { Actor, SkillSlot } from '../sim/world.ts';
import { createAttentionMeter } from './attentionMeter.ts';
import { createFight } from './fight.ts';
import { createAimEase, createLockOn, createLockOnMark } from './lockOn.ts';
import { createPressAim } from './pressAim.ts';
import type { Session } from './session.ts';
import { createOwnBars } from './shownBars.ts';
import type { HitMoments } from './view/hitMoments.ts';
import { createHitMoments } from './view/hitMoments.ts';
import { createViewBuilder } from './view/viewBuilder.ts';
import type { WalkToGoal } from './walkToGoal.ts';
import {
    createWalkToGoal,
    getDropDestination,
    getEntityDestination,
    getMountDestination,
} from './walkToGoal.ts';

/** What was clicked, to walk there. */
export type Goal =
    { type: 'drop'; id: number; toHand: boolean } | { type: 'entity' | 'mount'; id: number };

/**
 * All that we know of one connection's world, and what we want there. Another connection may be to another world,
 * with someone else by the same id and another time, so each has one of its own, and nothing is ever reset. What
 * outlasts a connection belongs to whoever shows it instead.
 */
export interface PlayedWorld {
    readonly session: Session;
    readonly viewBuilder: ReturnType<typeof createViewBuilder>;
    readonly hitMoments: HitMoments;

    /** Whether this connection knows which character or class we want, as far as we have said. */
    hasAsked: boolean;
    /** Whether we asked for the last character again, and wait for the answer. */
    isGoingBack: boolean;
    /** Whether we had a player in the last frame. */
    wasPlaying: boolean;
    /** The character that the server let us in with, once we have remembered it. */
    playedCharacter: string | undefined;

    /** Everyone, as last shown. */
    shownActors: readonly Actor[];
    /** The opponent under the pointer, as last shown. */
    pointedAt: Actor | undefined;
    /** The ally under the pointer, as last shown, if we could heal them. */
    pointedAlly: Actor | undefined;
    /** The opponent our aim is locked on to, as last shown. */
    lockedOn: Actor | undefined;
    readonly lockOn: ReturnType<typeof createLockOn>;
    readonly lockOnMark: ReturnType<typeof createLockOnMark>;
    readonly aimEase: ReturnType<typeof createAimEase>;
    /** What the pointer was on for each skill, as long as its key was down. */
    readonly pressAim: ReturnType<typeof createPressAim>;
    readonly fight: ReturnType<typeof createFight>;
    /** Whether clicks are meant for a fight, as of the last frame. */
    isInFight: boolean;
    readonly ownBars: ReturnType<typeof createOwnBars>;

    /** Walks to what was clicked. */
    readonly walkToGoal: WalkToGoal<Goal>;
    /** Whether we walked in the last tick. */
    wasWalking: boolean;
    /** What was asked for in the last tick, and what was in use after it. */
    asked: { slot: SkillSlot; during: string | undefined } | undefined;
    /** What to do with items, one per tick, in order. */
    readonly itemActions: ItemAction[];
    /** What we last tried to pick up, and when it had dropped then. */
    askedFor: { id: number; droppedAt: number } | undefined;
    /** Whom to hop on, by id, or that we want to hop off, until the next tick. */
    rideWish: number | 'off' | undefined;
    /** The entity whose menu is open, by its id. */
    asking: number | undefined;
    /** What the player chose from the choices of an entity, to use it with on the next tick. */
    chosen: { choice: number; difficulty?: string } | undefined;

    /** What has landed, so that its name shows. */
    landed: ReadonlySet<number>;
    /** The items on the ground whose names are in sight, by id. */
    seenItems: readonly number[];
    /** What people in town say on their own, and until when, in ticks. */
    readonly remarks: Map<number, { text: string; until: number }>;
    /** Who in town looks at which player, and until when, in ticks. */
    readonly staring: Map<number, { actor: number; until: number }>;
    readonly measureAttention: ReturnType<typeof createAttentionMeter>;
}

/** Everything as it is before anything has happened, for a connection that has just been made. */
export function createPlayedWorld(content: Content, session: Session): PlayedWorld {
    return {
        session,
        // Shots end at the walls of wherever we are, and what rolls at anything solid.
        viewBuilder: createViewBuilder(
            content,
            (from, to) => session.ground.findStop(from, to),
            (from, to, radius) => findRollEnd(session.ground, from, to, radius),
        ),
        hitMoments: createHitMoments(content),
        hasAsked: false,
        isGoingBack: false,
        wasPlaying: false,
        playedCharacter: undefined,
        shownActors: [],
        pointedAt: undefined,
        pointedAlly: undefined,
        lockedOn: undefined,
        lockOn: createLockOn(),
        lockOnMark: createLockOnMark(content),
        aimEase: createAimEase(),
        pressAim: createPressAim(),
        fight: createFight(content),
        isInFight: false,
        ownBars: createOwnBars(),
        walkToGoal: createWalkToGoal((goal) => findDestination(content, session, goal)),
        wasWalking: false,
        asked: undefined,
        itemActions: [],
        askedFor: undefined,
        rideWish: undefined,
        asking: undefined,
        chosen: undefined,
        landed: new Set(),
        seenItems: [],
        remarks: new Map(),
        staring: new Map(),
        measureAttention: createAttentionMeter((attention) => session.tellAttention(attention)),
    };
}

function findDestination(content: Content, { world }: Session, { type, id }: Goal) {
    if (type === 'drop') {
        const drop = world.drops.find((other) => other.id === id);
        return drop && getDropDestination(drop);
    }
    if (type === 'mount') {
        const mount = world.actors.find((other) => other.id === id);
        return mount && getMountDestination(mount);
    }
    const entity = world.plainEntities.find((other) => other.id === id);
    return entity && getEntityDestination(entity, getEntityDef(content, entity.kind).reach ?? 0);
}
