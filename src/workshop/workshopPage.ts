import { REPORT } from '../client/bindings.ts';
import { createKeywordStack } from '../client/keywordStack.ts';
import { content } from '../content/gameContent.ts';
import { createAffixGrid } from './affixGrid.ts';
import { createBalanceView } from './balanceView.ts';
import { createBrowserView } from './browserView.ts';
import { createChangesView, listUnsent } from './changesView.ts';
import { createDraft, STORED_AS } from './draft.ts';
import { countIssues, createIssuesView } from './issuesView.ts';
import { createKeywordsView } from './keywordsView.ts';
import type { Part } from './pageParts.ts';
import { fill, isField, make } from './pageParts.ts';
import { createDraftUpgrade } from './oldDrafts.ts';
import { rollAgain } from './previewPane.ts';
import { createProblemReport } from './problemReport.ts';
import { createTagsView } from './tagsView.ts';
import type { View } from './workshopAddress.ts';
import { formatAddress, parseAddress, VIEWS } from './workshopAddress.ts';
import { createWorkshopConnection } from './workshopConnection.ts';
import type { Workshop } from './workshopState.ts';
import { createWorkshop } from './workshopState.ts';
import './workshop.css';

// The item workshop: a page of its own to browse, check and edit items, affixes, tags and keywords. It never changes the
// code: edits are a draft in this browser, which is sent to the server as a report.

const TITLES: Readonly<Record<View, string>> = {
    items: 'Items',
    affixes: 'Affixes',
    tags: 'Tags',
    keywords: 'Keywords',
    grid: 'Grid',
    issues: 'Issues',
    balance: 'Balance',
    changes: 'Changes',
};

const VIEW_PARTS: Readonly<Record<View, (workshop: Workshop) => Part>> = {
    items: (workshop) => createBrowserView(workshop, 'item'),
    affixes: (workshop) => createBrowserView(workshop, 'affix'),
    tags: createTagsView,
    keywords: createKeywordsView,
    grid: createAffixGrid,
    issues: createIssuesView,
    balance: createBalanceView,
    changes: createChangesView,
};

/** How many steps in the workshop lead here, kept with the browser's own history. */
const getDepth = () => (history.state as { depth?: number } | null)?.depth ?? 0;

let address = parseAddress(location.hash);
const draft = createDraft(localStorage, () => refresh(), createDraftUpgrade(content));
const workshop = createWorkshop(content, draft, createWorkshopConnection(), {
    getAddress: () => address,
    go(to, replace) {
        address = to;
        const url = formatAddress(to);
        if (replace) history.replaceState(history.state, '', url);
        else history.pushState({ depth: getDepth() + 1 }, '', url);
        refresh();
    },
});

// Before what it covers, so that Escape closes an explanation first.
createKeywordStack(document.body, () => workshop.drafted.content);
const tabs = make('nav', { className: 'tabs' });
const host = make('div', { className: 'view' });
const said = make('p', { className: 'said', attributes: { 'aria-live': 'polite' } });
const problems = createProblemReport(
    {
        listDraft: () => draft.list(),
        send: (report) => workshop.ask({ type: 'report', ...report }),
    },
    (text) => (said.textContent = text),
);
document.body.append(
    make('header', { className: 'top' }, make('strong', {}, 'Item workshop'), tabs, said),
    host,
);

let shown: { view: View; part: Part } | undefined;

function refresh(): void {
    const { view } = address;
    if (shown?.view !== view) {
        shown = { view, part: VIEW_PARTS[view](workshop) };
        fill(host, shown.part.element);
    }
    const counts: Partial<Record<View, number>> = {
        issues: countIssues(workshop),
        changes: listUnsent(workshop).length,
    };
    fill(
        tabs,
        ...VIEWS.map((one) =>
            make(
                'a',
                {
                    href: workshop.link({ view: one, id: undefined }),
                    dataset: { key: one },
                    attributes: one === view ? { 'aria-current': 'page' } : {},
                },
                TITLES[one],
                one in counts && make('span', { className: 'count' }, `${counts[one] || ''}`),
            ),
        ),
    );
    shown.part.refresh();
    document.title = `${address.id ?? TITLES[view]} · Item workshop`;
}

/** Moves through whatever the view lists: opens the next one in a list, or else only goes there. */
function moveBy(step: number): void {
    const rows = [...host.querySelectorAll<HTMLAnchorElement>('a.row')];
    const focused = rows.findIndex((row) => row === document.activeElement);
    const current = rows.findIndex((row) => row.hasAttribute('aria-current'));
    const isList = host.querySelector('.list') !== null;
    const at = isList ? current : focused;
    const next = rows[Math.min(rows.length - 1, Math.max(0, at + step))];
    if (!next) return;
    const { key } = next.dataset;
    if (isList && key !== undefined) workshop.go({ id: key, wanted: [] }, true);
    const row = isList ? host.querySelector<HTMLAnchorElement>('a.row[aria-current]') : next;
    row?.scrollIntoView({ block: 'nearest' });
    // While searching, one goes on typing.
    if (document.activeElement?.matches('input[type=search]') !== true)
        row?.focus({ preventScroll: true });
}

/** One step back: out of a field, then to where one was before. */
function goBack(target: EventTarget | null): void {
    if (isField(target)) {
        if (target instanceof HTMLInputElement && target.type === 'search' && target.value !== '') {
            target.value = '';
            workshop.go({ search: '' }, true);
        }
        target.blur();
    } else if (getDepth() > 0) history.back();
}

window.addEventListener('keydown', (event) => {
    const { key, target } = event;
    if (event.code === REPORT.code) {
        event.preventDefault();
        if (!event.repeat) problems.start();
        return;
    }
    const isSearch = target instanceof HTMLInputElement && target.type === 'search';
    if (key === 'Escape') {
        event.preventDefault();
        return goBack(target);
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[key];
    if (step !== undefined && (isSearch || !isField(target))) {
        event.preventDefault();
        return moveBy(step);
    }
    if (isField(target)) return;
    const isCommand = event.ctrlKey || event.metaKey;
    if (key === 'z' && isCommand && !event.shiftKey) {
        event.preventDefault();
        draft.undo();
    } else if (isCommand || event.altKey) return;
    else if (key === '/') {
        const search = host.querySelector<HTMLInputElement>('input[type=search]');
        if (!search) return;
        event.preventDefault();
        search.focus();
        search.select();
    } else if (key === 'r' && host.querySelector('.preview')) rollAgain(workshop);
});

// Our own links change what is shown without loading the page, as a step to go back from.
document.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[href^="#/"]') : null;
    if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    workshop.go(parseAddress(link.getAttribute('href') ?? ''));
});
window.addEventListener('popstate', () => {
    address = parseAddress(location.hash);
    refresh();
});
document.addEventListener('focusout', () => draft.settle());
// Another tab of the workshop has the same draft.
window.addEventListener('storage', ({ key }) => {
    if (key === STORED_AS) draft.reload();
});

refresh();
host.querySelector('a.row[aria-current]')?.scrollIntoView({ block: 'center' });
document.body.dataset.ready = 'true';
// One that was being written when the page reloaded goes on, with a new picture.
if (problems.hasDraft) problems.start();
