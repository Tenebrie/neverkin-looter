import type { Content } from '../sim/content.ts';
import { getOpenChoice } from './characterEntry.ts';
import type { EditMode } from './editMode/editMode.ts';
import type { OpenPanels } from './openPanels.ts';
import type { PlayedWorld } from './playedWorld.ts';
import type { Renderer } from './render/renderer.ts';
import type { ReportBox } from './reportBox.ts';
import { captureScreen, describeInterface } from './reportCapture.ts';
import { describeTuned } from './terminal/tuneCommand.ts';
import { tuning } from './tuning.ts';

export interface Reporting {
    /** Takes a picture and asks what happened, if there is anything to report. */
    start(): void;
    /**
     * Starts one if the player asks for it, or if one was being written when the page reloaded, which goes on with a
     * new picture. Call once per frame.
     */
    update(isWanted: boolean): void;
}

/** What the player reports, with a picture of the game and the interface. */
export function createReporting({
    content,
    renderer,
    reportBox,
    editMode,
    panels,
    areHitboxesShown,
    describeClient,
    redraw,
    say,
    getPlayed,
}: {
    content: Content;
    renderer: Pick<Renderer, 'capture'>;
    reportBox: ReportBox;
    editMode: Pick<EditMode, 'describe' | 'showNotes'>;
    panels: Pick<OpenPanels, 'describe'>;
    areHitboxesShown: () => boolean;
    /** Facts about the page and the computer. */
    describeClient: () => Record<string, unknown>;
    /** Has the next frame drawn even while paused. */
    redraw: () => void;
    say: (text: string) => void;
    getPlayed: () => PlayedWorld;
}): Reporting {
    /** Whether a report from before a reload has had its chance to go on. */
    let isResumed = false;
    /** The picture of the report being written, which may still be taken when the next one starts. */
    let reportPicture: Promise<unknown> | undefined;

    /** Whether there is anything to report: the game, or the choice of a character. */
    const canReport = () => {
        const played = getPlayed();
        const isAnyone = played.session.player ?? getOpenChoice(played);
        return isAnyone !== undefined && !reportBox.isOpen;
    };

    /** Takes a picture of the game and the interface at once, then asks what happened. */
    const start = () => {
        if (!canReport()) return;
        const { session, pointedAt, lockedOn } = getPlayed();
        const ui = describeInterface(content, {
            player: session.player,
            panels: { ...panels.describe(), characters: session.choice !== undefined },
            pointedAt,
            lockedOn,
            hitboxes: areHitboxesShown(),
        });
        const tuned = describeTuned(tuning);
        const edits = editMode.describe();
        const hideNotes = editMode.showNotes();
        // Alone, the world waits as it is in the picture until the report has been sent.
        session.setMenu(true);
        // Even while paused, so that the picture is taken at once.
        redraw();
        void renderer.capture().then((scene) => {
            // Before the box opens, which the picture leaves out all the same.
            const picture = captureScreen(
                scene,
                (element) => element.id === 'report' || element.matches('#edit-mode .lit'),
            );
            reportPicture = picture;
            void picture.then(hideNotes);
            reportBox.open((note) => {
                const client = {
                    ...describeClient(),
                    ...(tuned.length > 0 && { tuned }),
                    ...(edits.length > 0 && { edits }),
                };
                void picture.then(async ({ image, ...capture }) => {
                    // It may have taken long enough for another connection.
                    const name = await getPlayed().session.report({
                        ...{ note, image, client },
                        ui: { ...ui, ...capture },
                    });
                    const without = capture.capture === 'plain' ? ', without the interface' : '';
                    say(
                        name === null
                            ? 'The report was not saved'
                            : `Report saved: ${name}${without}`,
                    );
                });
            });
            void picture.then(({ capture }) => {
                if (capture === 'plain' && reportPicture === picture)
                    reportBox.mention('The picture shows the game without the interface');
            });
        });
    };

    return {
        start,
        update(isWanted) {
            if (isWanted || (!isResumed && reportBox.hasDraft)) start();
            isResumed ||= canReport() || reportBox.isOpen;
        },
    };
}
