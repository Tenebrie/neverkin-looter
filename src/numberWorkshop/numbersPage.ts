import { content } from '../content/gameContent.ts';
import type { Content } from '../sim/content.ts';
import { getActorDefOfKind } from '../sim/content.ts';
import { createKeywordStack } from '../client/keywordStack.ts';
import { toTitle } from '../workshop/catalogue.ts';
import { fill, make, makeChoices } from '../workshopKit/pageParts.ts';
import { createTopBar } from '../workshopKit/topBar.ts';
import '../workshopKit/workshopKit.css';
import { closeTip } from './charts/chartParts.ts';
import type { EnemyCount } from './expectedCurve.ts';
import { BUILD_NAMES, BUILDS } from './expectedCurve.ts';
import measured from './measured.json';
import measuredGear from './measuredGear.json';
import type { GearMeasurements, Measurements } from './measurements.ts';
import type { NumbersAddress } from './numbersAddress.ts';
import { parseNumbersAddress, writeNumbersAddress } from './numbersAddress.ts';
import './numberWorkshop.css';
import { makeAffixSection } from './sections/affixSection.ts';
import { makeBuildSection } from './sections/buildSection.ts';
import { makeDamageSection } from './sections/damageSection.ts';
import { makeGearSection } from './sections/gearSection.ts';
import { makeItemSection } from './sections/itemSection.ts';
import { makeRiftSection } from './sections/riftSection.ts';
import type { NumbersView } from './sections/sectionParts.ts';
import { makeWeaponSection } from './sections/weaponSection.ts';
import { makeTypeSection } from './sections/typeSection.ts';

// The number workshop: a page of its own that shows what the game measures, next to the curve that it should
// follow. It only shows what `npm run numbers` wrote, and never changes anything.

const measurements = measured as unknown as Measurements;
const gearMeasurements = measuredGear as unknown as GearMeasurements;
const game: Content = content;
const kinds = measurements.starts.map(({ kind }) => kind);
const nameOf = (kind: string) => getActorDefOfKind(game, kind).name ?? toTitle(kind);

const controls = make('div', { className: 'filters' });
const page = make('div', { className: 'sections' });

const readAddress = () => parseNumbersAddress(location.hash, kinds);

function go(change: Partial<NumbersAddress>): void {
    history.replaceState(null, '', writeNumbersAddress({ ...readAddress(), ...change }));
    refresh();
}

function refresh(): void {
    closeTip();
    const address = readAddress();
    const view: NumbersView = { measurements, address, go, nameOf };
    fill(
        controls,
        makeChoices(
            'Players',
            BUILD_NAMES,
            (one) => one === address.build,
            (build) => go({ build }),
            (one) => BUILDS[one].name,
        ),
        makeChoices(
            'Class',
            kinds,
            (one) => one === address.kind,
            (kind) => go({ kind }),
            nameOf,
        ),
        makeChoices<EnemyCount>(
            'Enemies',
            [1, 5],
            (one) => one === address.enemies,
            (enemies) => go({ enemies }),
            (one) => (one === 1 ? 'One enemy' : 'Five enemies'),
        ),
        makeChoices(
            'Levels',
            ['today', 'beyond'],
            (one) => (one === 'beyond') === address.beyond,
            (one) => go({ beyond: one === 'beyond' }),
            (one) =>
                one === 'beyond' ? 'All levels' : `Up to level ${measurements.today.riftLevel}`,
        ),
    );
    fill(
        page,
        makeDamageSection(view),
        makeTypeSection(view, gearMeasurements),
        makeWeaponSection(view, gearMeasurements),
        makeBuildSection(view, gearMeasurements),
        makeItemSection(view, gearMeasurements),
        makeAffixSection(view, gearMeasurements),
        makeGearSection(view),
        makeRiftSection(view),
    );
}

const { on, commit, changed } = measurements.measured;
const top = createTopBar({ workshop: 'numbers', parts: [controls] });
top.say(
    `Measured ${on} at ${commit}${changed ? ' with changes' : ''}, again with `,
    make('code', {}, 'npm run numbers'),
);
document.body.append(
    top.element,
    make('div', { className: 'view' }, make('main', { className: 'number-workshop' }, page)),
);
createKeywordStack(document.body, () => game);
window.addEventListener('hashchange', refresh);
refresh();
