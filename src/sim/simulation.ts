import { createAbilities } from './abilities.ts';
import { setAccount } from './accounts.ts';
import { keepTarget } from './aiming.ts';
import { EMPTY_COLLECTION } from './collection.ts';
import { createAttempt } from './attempt.ts';
import { createAuction } from './auction.ts';
import { createAilments } from './ailments.ts';
import type { Interventions } from './interventions.ts';
import { createInterventions } from './interventions.ts';
import { createKillCredit } from './killCredit.ts';
import { wakeMonsters } from './ai.ts';
import { refresh } from './actorFields.ts';
import { getMaxHealth, isStunned } from './actorStats.ts';
import { createBuffEffects, giveBuff, WEAR_SECONDS } from './buffs.ts';
import type { CombatHost, Disagreement } from './combat.ts';
import { VERDICT_SECONDS } from './combat.ts';
import { createCombat } from './combat.ts';
import { recover } from './defences.ts';
import { getStats } from './stats.ts';
import { TICK_RATE } from './config.ts';
import type { Content } from './content.ts';
import { getActorDef, getActorDefOfKind, isPlayer } from './content.ts';
import { controlActor } from './control.ts';
import type { SimEvent } from './events.ts';
import { applySkillChoice } from './skillChoice.ts';
import { createExperience } from './experience.ts';
import { createGroundSource } from './ground.ts';
import { asItIs } from './healing.ts';
import { changeItems } from './itemChange.ts';
import { forgetOnDeath, settleLostAffixes } from './lostAffixes.ts';
import { createMoments } from './moments.ts';
import { dateNews } from './heardBuffs.ts';
import { passKnocks } from './knocks.ts';
import { spreadActors } from './movement.ts';
import { isReeling } from './setBacks.ts';
import { findGroup } from './presence.ts';
import type { Absence } from './absence.ts';
import { recordAbsence, resumeAbsence } from './absence.ts';
import { growItems, hideGrown, restoreGrown } from './grownItems.ts';
import { addToBag, dress, EMPTY_INVENTORY, fitToBody } from './inventory.ts';
import { createVampirism } from './vampirism.ts';
import { createLoot } from './loot.ts';
import { updateNotices } from './stickyFingers.ts';
import { createMonsterDrops } from './monsterDrops.ts';
import { canPickUp, findPassengers, pickUp, putDown, updateCarried } from './carrying.ts';
import { createTreats } from './treats.ts';
import { ride, updateRiders } from './riding.ts';
import { createRifts, isTraining } from './rift.ts';
import type {
    SavedAccount,
    SavedCharacter,
    SavedDrop,
    SavedGarment,
    SavedItem,
    SavedWorld,
} from './savedGame.ts';
import {
    getDropExtra,
    restoreClothes,
    isKnownItem,
    getSavedBody,
    restoreInventory,
    restoreItem,
    restoreLocker,
} from './savedGame.ts';
import { restockShops, rollShelves } from './shopStock.ts';
import { updateSpawner } from './spawner.ts';
import { createThorns } from './thorns.ts';
import { createSharedHits } from './sharedHits.ts';
import { createTies } from './ties.ts';
import { passName } from './units.ts';
import type { Actor, ActorInput, Inputs, World } from './world.ts';
import { createIdentity, spawnActor } from './world.ts';

/** What the simulation needs from whatever runs it. */
export interface Host {
    /**
     * Must resolve only once no promise code is left to run, which takes a fresh turn of the event
     * loop. The world must not be changed from outside in the meantime.
     */
    settle: () => Promise<unknown>;
    /**
     * Something threw, such as code in content. What it was about to do is lost, such as that use of a
     * skill, one reaction or an actor's turn, and the game goes on.
     */
    onError: (error: unknown) => void;
    onDisagreement: (disagreement: Disagreement) => void;
}

export interface Simulation {
    readonly world: World;
    /**
     * Advances the world by one tick, and finishes once every ability has run as far as it can.
     * Actors without input or AI come to a stop.
     */
    step(inputs: Inputs): Promise<SimEvent[]>;
    /** Lets an actor decide for itself whether attacks touched it, through its input. */
    addJudge(id: number): void;
    /**
     * Makes a living player start over as another kind of actor. Only possible in the town, unless
     * `anywhere` is set.
     */
    changeKind(id: number, kind: string, options?: { anywhere?: boolean }): void;
    /** Returns what is needed to let a player go on later. */
    removeActor(id: number): Absence | undefined;
    /** Lets a new actor go on where a player left. */
    resume(actor: Actor, absence: Absence): void;
    /**
     * Gives a new actor in the town what was saved about a character of its kind. Returns the items
     * that the game doesn't have.
     */
    restore(
        actor: Actor,
        saved: Pick<SavedCharacter, 'experience' | 'skills' | 'items' | 'lootQueue'>,
    ): SavedItem[];
    /**
     * Adds what was saved that someone has in the town, for `Actor.account`, and stocks the shops for them.
     * Returns which it is, and what of the locker has to stay in the file.
     */
    addAccount(saved: SavedAccount): {
        account: number;
        waiting: SavedItem[];
        waitingClothes: SavedGarment[];
    };
    /** Gives a new world what was saved about one. Returns the items that the game doesn't have. */
    restoreWorld(saved: SavedWorld): SavedDrop[];
    /** What can be done to the world from outside its rules, between two ticks. */
    readonly interventions: Interventions;
}

/**
 * Runs a world. Everything in `World` is plain data, but abilities in progress are running code
 * and live only here. So a world can be copied, but a fight can't be resumed from the copy.
 */
export function createSimulation(content: Content, world: World, host: Host): Simulation {
    let events: SimEvent[] = [];
    let stepping = false;
    const emit = (event: SimEvent) => events.push(event);
    const createId = () => world.nextId++;
    const attempt = createAttempt(host.onError);
    // Those in a world that was kept may lack what grows on them by now.
    for (const actor of world.actors) attempt(() => growItems(content, actor, createId));
    const credit = createKillCredit(world);
    const groundFor = createGroundSource(content);
    const auction = createAuction(content, world);
    const combatHost: CombatHost = {
        emit,
        onHit(actor, hit) {
            credit.note(actor.id, hit.source);
            rifts.pens.note(actor);
            moments.hitTaken(actor, hit.amount, hit.source);
            thorns.struck(actor, hit);
        },
        onTypes: (actor, source, parts, buildUp) => ailments.hit(actor, source, parts, buildUp),
        onLanded(attack, amount, landing) {
            const { source, target, types = { physical: 1 }, critical = false, cause } = attack;
            const attacker = world.actors.find(({ id }) => id === source);
            const hit = { target, amount, types, critical };
            if (attacker) moments.tell(attacker, 'anyHit', { ...hit, ...(cause && { cause }) });
            if (cause === 'shared') return;
            sharedHits.note(attack, landing);
            ties.share(attack, amount);
            if (cause === 'item' || !attacker) return;
            vampirism.hit(attacker, amount);
            moments.tell(attacker, 'hit', { ...hit, ...(cause && { cause }) });
            if (!attack.swing || attack.swing.hasHit) return;
            attack.swing.hasHit = true;
            moments.tell(attacker, 'swing');
        },
        settle: (attack, amount) => sharedHits.settle(attack, amount),
        onMended: (actor, source, parts, buildUp) => ailments.hit(actor, source, parts, buildUp),
        onAbsorbed: (actor, type, amount) => moments.tell(actor, 'absorbed', { type, amount }),
        onShielded: (actor, { amount, source }) => moments.shielded(actor, amount, source),
        onHurt(actor, hit) {
            credit.note(actor.id, hit.source);
            moments.damaged(actor, hit.amount, hit.source);
        },
        onDashStopped: (actor) => abilities.stopCarrying(actor),
        onDeath(actor, had, killer) {
            abilities.cancel(actor.id);
            forgetOnDeath(content, actor);
            buffs.died(actor, had);
            moments.died({ target: actor, had }, killer, credit.settle(actor.id, killer));
            rifts.pens.note(actor);
            const isWorthIt = !isTraining(world, actor);
            if (isWorthIt) drops.died(actor, had);
            passName(world, actor);
            if (isWorthIt) experience.died(actor, had);
        },
        onBreak: (id) => abilities.cancel(id),
        onPushed: (actor, by, seconds) => ties.drag(actor, by, seconds),
        onDisagreement: host.onDisagreement,
    };
    const combat = createCombat(content, world, combatHost, groundFor);
    const buffs = createBuffEffects(
        content,
        world,
        () => combat,
        (user, skill, had, options) => abilities.cast(user, skill, had, options),
        (actor) => moments.tell(actor, 'pulse', WEAR_SECONDS),
    );
    const sharedHits = createSharedHits(content, world, () => combat, groundFor);
    const thorns = createThorns(content, world, () => combat);
    const ailments = createAilments(content, world, () => combat, emit, attempt);
    const ties = createTies(
        content,
        world,
        () => combat,
        emit,
        (user, skill, had) => abilities.cast(user, skill, had),
        (spot, radius) => groundFor(world).findSpot(spot, radius),
    );
    const treats = createTreats(
        content,
        world,
        combat,
        (target, buff, source, stacks) => giveBuff(content, target, buff, source, { stacks }),
        emit,
        (spot, radius) => groundFor(world).findSpot(spot, radius),
    );
    const moments = createMoments(
        content,
        world,
        () => combat,
        emit,
        (actor, source, parts) => ailments.hit(actor, source, parts),
        (user, skill, at) => abilities.cast(user, skill, user.buffs, { at }),
        attempt,
    );
    const removeActor = (id: number) => {
        combat.remove(id);
        abilities.cancel(id);
        ties.forget(id);
        credit.forget(id);
        world.actors = world.actors.filter((actor) => actor.id !== id);
    };
    const vampirism = createVampirism(content, world, () => combat);
    const loot = createLoot(content, world, groundFor, emit);
    const drops = createMonsterDrops(content, world, loot);
    const experience = createExperience(content, world, emit);
    const rifts = createRifts(
        content,
        world,
        combat,
        emit,
        removeActor,
        loot,
        drops,
        groundFor,
        (actor) => abilities.stopCarrying(actor),
        () => restockShops(content, world),
        (isMeant) => abilities.stopAll(isMeant),
    );
    const abilities = createAbilities(
        content,
        world,
        combat,
        emit,
        {
            goHome: (user) => rifts.goHome(user),
            summon: (kind, position, traits) => {
                const { radius } = getActorDefOfKind(content, kind);
                const spot = groundFor(world).findSpot(position, radius);
                spawnActor(world, content, kind, spot, traits).summoned = true;
            },
            ties,
            lay: (user, kind, position) => treats.lay(user, kind, position),
            carrying: {
                canPickUp: (user, target) => canPickUp(content, world.actors, user, target),
                pickUp: (user, target) => pickUp(content, world, user, target),
                passengersOf: (user) => findPassengers(world.actors, user),
                putDown: (target, by) => putDown(content, target, by, groundFor(world)),
            },
        },
        host.onError,
        host.settle,
    );

    /** What happens to an actor before its turn. Returns whether it gets one. */
    const prepare = (actor: Actor): boolean => {
        if (actor.health <= 0) {
            const { respawnTime } = getActorDef(content, actor);
            if (respawnTime !== undefined && --actor.respawnIn <= 0) {
                actor.health = getMaxHealth(content, actor);
                actor.position = rifts.respawnPoint(actor);
            }
            return false;
        }

        findGroup(content, world, actor);
        // Before buffs, which may shed what something reacts to.
        moments.tell(actor, 'update');
        buffs.update(actor);
        combat.regainStamina(actor);
        recover(content, world, actor);
        const { naturalHealthRecovery } = getStats(content, actor);
        if (naturalHealthRecovery > 0)
            combat.heal(actor, asItIs(naturalHealthRecovery / TICK_RATE));
        if (actor.asleep) return false;
        if (!isStunned(content, actor)) buffs.cast(actor);
        return true;
    };

    /** What a player does with their items and with entities, after they have moved. */
    const handle = (
        actor: Actor,
        { item, interact, choice, difficulty, ride: wish }: Partial<ActorInput>,
    ) => {
        if (item) {
            if (changeItems(content, actor, () => loot.act(actor, item))) {
                abilities.cancel(actor.id);
                emit({ type: 'transform', actor: actor.id, position: { ...actor.position } });
            }
        }
        if (interact !== undefined) rifts.interact(actor, interact, { choice, difficulty });
        if (wish !== undefined) ride(content, world, actor, wish);
        // Riders go through with their mount. Whoever is carried isn't walking anywhere.
        if (actor.ridesOn === undefined && actor.carriedBy === undefined) rifts.touch(actor);
    };

    /**
     * From the first input that says what its client has heard, a player's pace goes by that. Not hearing of something is no
     * way to be rid of it, just as with verdicts.
     */
    const limitNews = (actor: Actor, input: ActorInput): ActorInput => {
        if (input.heard === undefined) return input;
        actor.news ??= [];
        const heard = Math.max(input.heard, world.tick - VERDICT_SECONDS * TICK_RATE);
        return { ...input, heard };
    };

    // Reactions are attempted one by one where they are called. Everything else,
    // such as what clients replay and the stats of affixes, may throw anywhere in these pieces.
    const runTick = async (inputs: Inputs) => {
        world.tick++;
        attempt(() => updateSpawner(world, content, groundFor(world)));
        const struck = rifts.pens.takeStruck();
        const woken = attempt(() => wakeMonsters(world, content, groundFor(world), struck)) ?? [];
        attempt(() => auction.open(woken));

        for (const actor of [...world.actors]) {
            for (const { skillChoice } of [inputs.get(actor.id) ?? []].flat())
                applySkillChoice(content, actor, skillChoice);
            if (!attempt(() => prepare(actor))) continue;
            const ground = groundFor(world);
            const input =
                inputs.get(actor.id) ??
                attempt(() =>
                    isStunned(content, actor) || isReeling(actor)
                        ? undefined
                        : keepTarget(world, content, actor, ground, auction.decide(actor, ground)),
                );
            const turns = input === undefined || 'move' in input ? [input] : input;
            for (const turn of turns) {
                if (actor.health <= 0) break;
                if (turn?.saw !== undefined) combat.see(actor.id, turn.saw);
                const { action: before } = actor;
                const told = turn && limitNews(actor, turn);
                attempt(() =>
                    controlActor(actor, told, content, ground, (action, ticksLate) =>
                        abilities.start(actor, action, ticksLate),
                    ),
                );
                attempt(() => auction.settle(actor, before));
                await abilities.finishTurn();
                for (const verdict of turn?.verdicts ?? [])
                    attempt(() => combat.judge(actor, verdict));
                if (actor.health <= 0 || !isPlayer(content, actor)) continue;
                attempt(() => handle(actor, turn ?? {}));
            }
        }

        attempt(() => auction.close());
        attempt(() => combat.expire());
        await abilities.resume().catch(host.onError);
        attempt(() => sharedHits.update());
        // After everyone has acted, so that a knock begins in the tick that it is told of, whoever acts first.
        attempt(() => {
            for (const actor of world.actors) passKnocks(content, actor, groundFor(world));
        });
        attempt(() => spreadActors(world, content, groundFor(world)));
        attempt(() => updateCarried(content, world));
        attempt(() => updateRiders(content, world));
        attempt(() => treats.update());
        attempt(() => rifts.update());
        attempt(() => updateNotices(content, world, emit));
        attempt(() => ties.update());
        dateNews(world.actors, world.tick);
        world.actors = world.actors.filter(
            (actor) => actor.health > 0 || getActorDef(content, actor).respawnTime !== undefined,
        );
        combat.endTick();
    };

    return {
        world,
        async step(inputs) {
            if (stepping) throw new Error('step() was called before the previous one finished');
            stepping = true;
            try {
                await runTick(inputs);
            } finally {
                stepping = false;
            }
            const happened = events;
            events = [];
            return happened;
        },
        addJudge: (id) => combat.addJudge(id),
        changeKind(id, kind, { anywhere = false } = {}) {
            const actor = world.actors.find((other) => other.id === id);
            if (!actor || actor.kind === kind || actor.health <= 0) return;
            if (!anywhere && rifts.isInside(actor)) return;
            abilities.cancel(id);
            ties.forget(id);
            const { body: last, gender } = actor;
            const { body: lastBody = { slots: [] } } = getActorDef(content, actor);
            const canKeep = last !== undefined && content.classes?.[kind]?.bodies.includes(last);
            const identity = createIdentity(content, kind, {
                ...(canKeep && { body: last }),
                ...(gender && { gender }),
            });
            const { body, wears = [] } = getActorDef(content, {
                ...identity,
                ...(actor.inventory && { inventory: actor.inventory }),
            });
            let before = actor.inventory;
            if (actor.inventory && body) {
                before = actor.inventory;
                const fitted = fitToBody(content, body, hideGrown(lastBody, actor.inventory));
                loot.dropAt(fitted.left, actor);
                actor.inventory = dress(content, body, fitted.inventory, wears, createId);
            }
            refresh(actor, 'classChange');
            delete actor.body;
            Object.assign(actor, identity);
            growItems(content, actor, createId);
            settleLostAffixes(content, actor, before);
            actor.health = getMaxHealth(content, actor);
        },
        removeActor(id) {
            const actor = world.actors.find((other) => other.id === id);
            if (!actor) return undefined;
            // Without room in the bag, it stays in their hand, as what lies in a rift may be gone.
            const { held, ...rest } = actor.inventory ?? EMPTY_INVENTORY;
            if (held) actor.inventory = addToBag(content, rest, held) ?? { ...rest, held };
            // Before what they keep is written down, which includes their buffs.
            ties.forget(id);
            const absence = recordAbsence(world, actor, rifts);
            rifts.forget(actor);
            removeActor(id);
            return absence;
        },
        resume(actor, absence) {
            resumeAbsence(content, world, actor, absence);
            // The town may have changed since, and there may be no ground now where they left.
            if (!rifts.isInside(actor)) {
                const { radius } = getActorDef(content, actor);
                actor.position = groundFor(world).findSpot(actor.position, radius);
            }
            rifts.arrive(actor);
        },
        restore(actor, { experience, skills, items: saved, lootQueue }) {
            const body = getSavedBody(content, actor, saved);
            const { dormant, others } = restoreGrown(content, actor, saved, createId);
            const { inventory, left, unknown } = restoreInventory(content, body, others, createId);
            if (body) actor.inventory = { ...inventory, dormant };
            actor.experience = experience;
            growItems(content, actor, createId);
            // As it is, so that a skill that only another build has is still there when that one runs again.
            if (skills) actor.chosenSkills = { ...skills };
            actor.lootQueue = [...lootQueue];
            loot.dropAt(left, actor);
            actor.health = getMaxHealth(content, actor);
            return unknown;
        },
        addAccount({ locker, scrap, clothes: saved, collection = EMPTY_COLLECTION }) {
            const account = world.nextId++;
            const { placed, waiting } = restoreLocker(content, locker, createId);
            const { clothes, waiting: waitingClothes } = restoreClothes(
                content,
                saved,
                () => world.nextId++,
            );
            const shelves = rollShelves(content, world, clothes);
            const has = { locker: placed, scrap, shelves, clothes, paid: {}, collection };
            setAccount(world, { account }, has);
            return { account, waiting, waitingClothes };
        },
        restoreWorld({ openRiftLevel, discovered, drops: saved }) {
            world.completedRiftLevel = openRiftLevel - 1;
            world.discovered = [...discovered];
            return saved.filter((drop) => {
                const { item, x, y, unidentified = false } = drop;
                if (!isKnownItem(content, item)) return true;
                const made = restoreItem(content, item, world.nextId++);
                loot.lay(made, { x, y }, { unidentified, ...getDropExtra(drop) });
                return false;
            });
        },
        interventions: createInterventions(content, world, {
            ...{ combat, experience, loot, rifts, groundFor, removeActor },
        }),
    };
}
