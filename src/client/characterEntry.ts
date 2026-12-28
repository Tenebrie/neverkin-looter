import { findLastCharacter, rememberCharacter } from './characterChoice.ts';
import { getChosenClass } from './chosenClass.ts';
import type { PlayedWorld } from './playedWorld.ts';
import type { CharacterChoice } from './session.ts';

/** Goes straight back in with the last character, after a reload or a lost connection. */
export function goBack(played: PlayedWorld): void {
    const { session } = played;
    const { choice } = session;
    if (!choice) return;
    if (!played.hasAsked) {
        played.hasAsked = true;
        const last = findLastCharacter(choice);
        if (last !== undefined) session.play(last);
        played.isGoingBack = last !== undefined;
    }
    // Then it has to be chosen after all.
    if (choice.refused) played.isGoingBack = false;
}

/** The characters to choose from, unless we are about to go on with the last one. */
export const getOpenChoice = ({
    isGoingBack,
    session,
}: Pick<PlayedWorld, 'isGoingBack' | 'session'>): CharacterChoice | undefined =>
    isGoingBack ? undefined : session.choice;

/** Notices who we play once we do, and calls `onEnter` as it begins. Call once per frame. */
export function followCharacter(played: PlayedWorld, onEnter: () => void): void {
    const { session } = played;
    const { player, character } = session;
    if (player && !played.wasPlaying) onEnter();
    played.wasPlaying = player !== undefined;
    if (!player) return;
    if (character !== played.playedCharacter) {
        played.playedCharacter = character;
        rememberCharacter(character);
    }
    // One that was played before keeps its class.
    if (played.hasAsked) return;
    played.hasAsked = true;
    const wanted = getChosenClass();
    const isGiven = character === undefined && !session.isBack;
    if (isGiven && wanted !== undefined && wanted !== player.kind) session.chooseClass(wanted);
}
