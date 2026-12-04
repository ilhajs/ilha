import { createInputHistory, isComposing } from "@ui-sdk/core";
import { atom, watch } from "ilha";

import { createAgent } from "../../src/agent.ts";
import {
  createHistory,
  describeEntry,
  stageChanges,
  type HistoryEntry,
} from "../../src/history.ts";
import { elementOf, observe, type ObservedChange } from "../../src/observe.ts";
import {
  Pagination,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationList,
  PaginationNext,
  PaginationPrevious,
  paginationRange,
} from "../../src/pagination.tsx";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "../../src/segmented-control.tsx";
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "../../src/slider.tsx";
import { Switch, SwitchThumb } from "../../src/switch.tsx";
import {
  createTimelineController,
  Timeline,
  TimelineConnector,
  TimelineItem,
  TimelineMarker,
  TimelineTime,
  TimelineTitle,
  type TimelineStatus,
} from "../../src/timeline.tsx";
import {
  visibleWaterfallRows,
  Waterfall,
  WaterfallAxis,
  WaterfallBar,
  WaterfallCell,
  WaterfallColumnHeader,
  WaterfallHeaderRow,
  WaterfallIndicator,
  WaterfallMark,
  WaterfallRow,
  WaterfallRowHeader,
  type WaterfallData,
} from "../../src/waterfall.tsx";
// Ported from vercel-labs/ui apps/docs/app/sink/tiles/records.tsx (Apache-2.0). React -> Ilha; behavior and styling unchanged.
import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  CaretLeftIcon,
  CaretRightIcon,
  SparkleIcon,
} from "../icons";
import type { Tile } from "../types";

let nextId = 0;
const uid = (p: string) => p + "-" + ++nextId;

/* Release history */

const releases: {
  version: string;
  dateTime: string;
  date: string;
  name: string;
  summary: string;
  commits: number;
  status: TimelineStatus;
}[] = [
  {
    version: "3.0",
    dateTime: "2026-03-04",
    date: "Mar 4",
    name: "The rewrite",
    summary: "A new sync engine and a sidebar you can collapse.",
    commits: 1204,
    status: "complete",
  },
  {
    version: "3.1",
    dateTime: "2026-04-15",
    date: "Apr 15",
    name: "Shared links",
    summary: "Links remember the folder they were opened from.",
    commits: 318,
    status: "complete",
  },
  {
    version: "3.2",
    dateTime: "2026-06-02",
    date: "Jun 2",
    name: "Search in files",
    summary: "Search matches what's inside a file, not only its name.",
    commits: 402,
    status: "complete",
  },
  {
    version: "3.3",
    dateTime: "2026-07-21",
    date: "Jul 21",
    name: "Resumable uploads",
    summary: "Uploads pick up where they stopped after the network drops.",
    commits: 276,
    status: "complete",
  },
  {
    version: "3.4",
    dateTime: "2026-09-08",
    date: "Sep 8",
    name: "Dark mode",
    summary: "Follows your system, with sharper avatars and icons.",
    commits: 189,
    status: "complete",
  },
  {
    version: "3.5",
    dateTime: "2026-11-12",
    date: "Nov 12",
    name: "Offline drafts",
    summary: "Write without a connection. Drafts sync when you're back.",
    commits: 441,
    status: "current",
  },
  {
    version: "3.6",
    dateTime: "2027-01-20",
    date: "Jan 20",
    name: "Comments",
    summary: "Threads on any line, with mentions and email replies.",
    commits: 97,
    status: "upcoming",
  },
];

const latestRelease = "3.5";

function ReleaseHistory() {
  const controller = atom.lazy(() => createTimelineController());
  const selected = atom(latestRelease);
  const release =
    releases.find((candidate) => candidate.version === selected()) ??
    releases[0];

  const scrub = (event: PointerEvent) => {
    if (!event.buttons) {
      return;
    }
    const item = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('[data-slot="timeline-item"]');
    if (item && item !== document.activeElement) {
      item.focus({ preventScroll: true });
    }
  };

  return (
    <div class="rc-releases">
      <div class="rc-release" data-status={release.status}>
        <div class="rc-release-head">
          <span class="rc-release-version">v{release.version}</span>
          <span class="rc-release-status">
            {release.status === "current"
              ? "Latest"
              : release.status === "upcoming"
                ? "Planned"
                : "Shipped"}
          </span>
          <button
            type="button"
            class="b-btn rc-release-latest"
            data-variant="ghost"
            hidden={selected() === latestRelease}
            onclick={() => controller().focus(latestRelease)}
          >
            Jump to latest
          </button>
        </div>
        <p class="rc-release-name" key={release.name}>
          {release.name}
        </p>
        <p class="rc-release-summary">{release.summary}</p>
        <p class="rc-release-meta">
          {release.date} · {release.commits.toLocaleString("en-US")} commits
        </p>
      </div>
      <Timeline
        orientation="horizontal"
        loop={false}
        controller={controller()}
        aria-label="Releases"
        class="rc-timeline"
        onpointerdown={scrub}
        onpointermove={scrub}
      >
        {releases.map((item) => (
          <TimelineItem
            key={item.version}
            value={item.version}
            status={item.status}
            class="rc-tl-item"
            data-selected={item.version === selected() || undefined}
            onfocus={() => selected.set(item.version)}
          >
            <TimelineMarker class="rc-tl-marker" />
            <TimelineConnector class="rc-tl-connector" />
            <TimelineTitle class="rc-tl-title">{item.version}</TimelineTitle>
            <TimelineTime datetime={item.dateTime} class="rc-tl-time">
              {item.date}
            </TimelineTime>
          </TimelineItem>
        ))}
      </Timeline>
    </div>
  );
}

/* Request waterfall */

const requests: WaterfallData = [
  { value: "document", label: "dashboard", start: 0, duration: 168 },
  { value: "styles", label: "app.css", start: 176, duration: 92 },
  {
    value: "script",
    label: "app.js",
    start: 180,
    duration: 386,
    children: [
      { value: "charts", label: "charts.js", start: 590, duration: 174 },
      { value: "table", label: "table.js", start: 598, duration: 122 },
    ],
  },
  { value: "font", label: "geist.woff2", start: 284, duration: 196 },
  {
    value: "projects",
    label: "api/projects",
    start: 612,
    duration: 248,
    children: [
      { value: "avatar-1", label: "ada.webp", start: 872, duration: 96 },
      { value: "avatar-2", label: "linus.webp", start: 878, duration: 132 },
    ],
  },
  { value: "usage", label: "api/usage", start: 620, duration: 412 },
  { value: "analytics", label: "insights.js", start: 1046, duration: 150 },
];

const requestInfo: Record<
  string,
  { type: string; size: string; status: number; initiator: string }
> = {
  document: { type: "doc", size: "14 kB", status: 200, initiator: "Other" },
  styles: { type: "css", size: "9 kB", status: 200, initiator: "dashboard" },
  script: { type: "js", size: "212 kB", status: 200, initiator: "dashboard" },
  charts: { type: "js", size: "88 kB", status: 200, initiator: "app.js" },
  table: { type: "js", size: "41 kB", status: 200, initiator: "app.js" },
  font: { type: "font", size: "48 kB", status: 200, initiator: "app.css" },
  projects: { type: "api", size: "3 kB", status: 200, initiator: "app.js" },
  "avatar-1": { type: "img", size: "6 kB", status: 200, initiator: "app.js" },
  "avatar-2": { type: "img", size: "7 kB", status: 304, initiator: "app.js" },
  usage: { type: "api", size: "1 kB", status: 200, initiator: "app.js" },
  analytics: { type: "js", size: "22 kB", status: 200, initiator: "app.js" },
};

const milliseconds = {
  style: "unit",
  unit: "millisecond",
  unitDisplay: "narrow",
} as const;

const requestFilters = [
  { value: "all", label: "All" },
  { value: "js", label: "JS" },
  { value: "api", label: "Fetch" },
  { value: "img", label: "Img" },
];

const requestsOfType = (type: string) =>
  type === "all"
    ? requests
    : requests.flatMap((item) => {
        const children = item.children?.filter(
          (child) => requestInfo[child.value].type === type
        );
        const kept = requestInfo[item.value].type === type || children?.length;
        return kept
          ? [{ ...item, children: children?.length ? children : undefined }]
          : [];
      });

function RequestWaterfall() {
  const filter = atom("all");
  const expanded = atom(["script", "projects"]);
  const selected = atom<string | null>("usage");
  const shown = requestsOfType(filter());
  const rows = visibleWaterfallRows(shown, expanded());
  const chosen = rows.find((row) => row.item.value === selected())?.item;
  const info = chosen && requestInfo[chosen.value];

  return (
    <div class="rc-network">
      <div class="rc-wf-toolbar">
        <span class="rc-wf-title">Network</span>
        <SegmentedControl
          aria-label="Request type"
          value={filter()}
          onValueChange={(value) => value && filter.set(value)}
          class="rc-seg"
        >
          <SegmentedControlIndicator class="rc-seg-indicator" />
          {requestFilters.map((option) => (
            <SegmentedControlItem
              key={option.value}
              value={option.value}
              class="rc-seg-item"
            >
              {option.label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </div>
      <Waterfall
        aria-label="Network requests"
        {...{ class: "rc-wf" }}
        items={shown}
        range={[0, 1200]}
        expanded={expanded()}
        onExpandedChange={(value) => expanded.set(value)}
        value={selected()}
        onValueChange={(value) => selected.set(value)}
        format={milliseconds}
        locale="en-US"
        getBarLabel={(request, { start, duration }) =>
          `${requestInfo[request.value].size}, starts at ${start}, takes ${duration}`
        }
      >
        <WaterfallHeaderRow class="rc-wf-head">
          <WaterfallColumnHeader class="rc-wf-name">Name</WaterfallColumnHeader>
          <WaterfallColumnHeader class="rc-wf-size">Size</WaterfallColumnHeader>
          <WaterfallColumnHeader aria-label="Timeline" class="rc-wf-axis">
            <WaterfallAxis maxTicks={5} class="rc-wf-ticks" />
            <WaterfallMark time={572} class="rc-wf-mark" data-kind="dcl">
              DCL
            </WaterfallMark>
            <WaterfallMark time={1032} class="rc-wf-mark" data-kind="load">
              Load
            </WaterfallMark>
          </WaterfallColumnHeader>
        </WaterfallHeaderRow>
        {rows.map(({ item }) => (
          <WaterfallRow
            key={item.value}
            value={item.value}
            class="rc-wf-row"
            data-type={requestInfo[item.value].type}
          >
            <WaterfallRowHeader class="rc-wf-name">
              {item.children && (
                <WaterfallIndicator class="rc-wf-caret">
                  <CaretRightIcon size={11} weight="bold" aria-hidden />
                </WaterfallIndicator>
              )}
              <span class="rc-wf-type" aria-hidden />
              <span class="rc-wf-label">{item.label}</span>
            </WaterfallRowHeader>
            <WaterfallCell class="rc-wf-size">
              {requestInfo[item.value].size}
            </WaterfallCell>
            <WaterfallBar class="rc-wf-bar" />
          </WaterfallRow>
        ))}
      </Waterfall>
      <p class="rc-wf-detail" aria-live="polite">
        {chosen && info ? (
          <>
            <span class="rc-wf-detail-name">{chosen.label}</span>
            <span data-status={info.status}>{info.status}</span>
            <span>{info.type}</span>
            <span>{chosen.duration} ms</span>
            <span class="rc-wf-detail-from">from {info.initiator}</span>
          </>
        ) : (
          <span>Select a request.</span>
        )}
      </p>
      <p class="rc-wf-summary">
        <span>
          {shown.flatMap((item) => [item, ...(item.children ?? [])]).length}{" "}
          requests
        </span>
        <span data-kind="dcl">DOMContentLoaded 572 ms</span>
        <span data-kind="load">Load 1.03 s</span>
      </p>
    </div>
  );
}

/* Invoices */

const INVOICES = 1269;
const PER_PAGE = 6;
const PAGE_COUNT = Math.ceil(INVOICES / PER_PAGE);

const customers = [
  "Northwind",
  "Acme Corp",
  "Globex",
  "Initech",
  "Umbrella",
  "Hooli",
  "Stark & Co",
  "Wayne Ent.",
  "Soylent",
  "Tyrell",
  "Cyberdyne",
];

const invoiceStatuses = ["Paid", "Paid", "Paid", "Due", "Overdue"] as const;

function invoicesOn(page: number) {
  const first = (page - 1) * PER_PAGE;
  return Array.from(
    { length: Math.min(PER_PAGE, INVOICES - first) },
    (_, offset) => {
      const index = first + offset;
      return {
        number: `INV-${String(24180 - index).padStart(5, "0")}`,
        customer: customers[(index * 7) % customers.length],
        amount: 120 + ((index * 937) % 4800),
        status: invoiceStatuses[(index * 3 + page) % invoiceStatuses.length],
      };
    }
  );
}

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

function Invoices() {
  const page = atom(4);
  const range = paginationRange({
    page: page(),
    pageCount: PAGE_COUNT,
    siblings: 0,
  });
  const first = (page() - 1) * PER_PAGE + 1;

  return (
    <div class="rc-invoices">
      <div class="rc-inv-head">
        <span class="rc-inv-title">Invoices</span>
        <span class="rc-inv-count">
          {first}–{Math.min(first + PER_PAGE - 1, INVOICES)} of{" "}
          {INVOICES.toLocaleString("en-US")}
        </span>
      </div>
      <ul
        class="rc-inv-list"
        key={page()}
        aria-label={`Invoices, page ${page()}`}
      >
        {invoicesOn(page()).map((invoice) => (
          <li key={invoice.number} class="rc-inv-row">
            <span class="rc-inv-who">
              <span class="rc-inv-customer">{invoice.customer}</span>
              <span class="rc-inv-number">{invoice.number}</span>
            </span>
            <span class="rc-inv-right">
              <span class="rc-inv-amount">
                {currency.format(invoice.amount)}
              </span>
              <span class="rc-inv-status" data-status={invoice.status}>
                {invoice.status}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p class="rc-inv-page" aria-hidden>
        Page {page()} of {PAGE_COUNT}
      </p>
      <Pagination
        aria-label="Invoice pages"
        pageCount={PAGE_COUNT}
        page={page()}
        onPageChange={(value) => page.set(value)}
        siblings={0}
        class="rc-pages"
      >
        <PaginationList class="rc-pages-list">
          <PaginationItem>
            <PaginationPrevious aria-label="Previous page" class="rc-page">
              <CaretLeftIcon size={13} weight="bold" aria-hidden />
            </PaginationPrevious>
          </PaginationItem>
          {range.map((item) => (
            <PaginationItem key={item}>
              {typeof item === "number" ? (
                <PaginationLink page={item} class="rc-page" />
              ) : (
                <PaginationEllipsis class="rc-page-gap">…</PaginationEllipsis>
              )}
            </PaginationItem>
          ))}
          <PaginationItem>
            <PaginationNext aria-label="Next page" class="rc-page">
              <CaretRightIcon size={13} weight="bold" aria-hidden />
            </PaginationNext>
          </PaginationItem>
        </PaginationList>
      </Pagination>
    </div>
  );
}

/* Board history */

let sharedAgent: ReturnType<typeof createAgent> | undefined;
const agentOf = () => (sharedAgent ??= createAgent());

const columns = ["To do", "Doing", "Done"] as const;
const priorities = ["Low", "Medium", "High"] as const;

const otherCards: Record<(typeof columns)[number], string> = {
  "To do": "Empty states",
  Doing: "Keyboard map",
  Done: "Dark mode",
};

const subscribeNever = () => () => {};

function BoardHistory() {
  let rootEl: HTMLDivElement | null = null;
  const historyRef = atom<ReturnType<typeof createHistory> | null>(null, {
    snapshot: false,
  });
  const status = atom<string>("Doing");
  const priority = atom<string>("Medium");
  const blocked = atom(false);
  const log = atom<{
    entries: readonly HistoryEntry[];
    position: number;
  }>({ entries: [], position: 0 });
  const undoKeys = atom(
    typeof navigator === "undefined"
      ? "⌘Z"
      : /Mac|iPhone|iPad/.test(navigator.platform)
        ? "⌘Z"
        : "Ctrl+Z"
  );
  watch.once(() => subscribeNever());
  const stagedAt = atom<number | undefined>(undefined);

  watch.once(() => {
    const history = createHistory(agentOf(), {
      within: () => rootEl,
    });
    historyRef.set(history);
    const stop = history.subscribe(() =>
      log.set({ entries: history.entries(), position: history.position() })
    );
    return () => {
      stop();
      history.destroy();
    };
  });

  const { entries, position } = log();
  const seek = (to: number) => historyRef()?.seek(to);
  const isStaged = stagedAt() !== undefined && position > stagedAt()!;

  const suggest = async () => {
    const before = position;
    const { applied } = await stageChanges(agentOf(), [
      { ref: "Card status", value: "Done" },
      { ref: "Card priority", value: "High" },
    ]);
    if (applied.length) {
      stagedAt.set(before);
    }
  };

  const discard = () => {
    if (stagedAt() !== undefined) {
      seek(stagedAt()!);
    }
    stagedAt.set(undefined);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (
      event.key.toLowerCase() !== "z" ||
      !(event.metaKey || event.ctrlKey) ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    seek(event.shiftKey ? position + 1 : position - 1);
  };

  return (
    <div
      class="rc-board"
      ref={(el) => {
        rootEl = el;
      }}
      onkeydown={onKeyDown}
    >
      <div class="rc-columns" aria-hidden>
        {columns.map((column) => (
          <div
            key={column}
            class="rc-column"
            data-current={column === status() || undefined}
          >
            <span class="rc-column-name">{column}</span>
            <span class="rc-card rc-card-quiet">{otherCards[column]}</span>
            {column === status() && (
              <span
                class="rc-card"
                data-priority={priority()}
                data-blocked={blocked() || undefined}
              >
                <span class="rc-card-title">Offline drafts</span>
                <span class="rc-card-meta">
                  <span class="rc-card-priority">{priority()}</span>
                  {blocked() && <span class="rc-card-blocked">Blocked</span>}
                </span>
              </span>
            )}
          </div>
        ))}
      </div>

      <div class="rc-controls">
        <SegmentedControl
          aria-label="Card status"
          defaultValue="Doing"
          onValueChange={(value) => value && status.set(value)}
          class="rc-seg"
        >
          <SegmentedControlIndicator class="rc-seg-indicator" />
          {columns.map((column) => (
            <SegmentedControlItem
              key={column}
              value={column}
              class="rc-seg-item"
            >
              {column}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        <SegmentedControl
          aria-label="Card priority"
          defaultValue="Medium"
          onValueChange={(value) => value && priority.set(value)}
          class="rc-seg"
        >
          <SegmentedControlIndicator class="rc-seg-indicator" />
          {priorities.map((level) => (
            <SegmentedControlItem key={level} value={level} class="rc-seg-item">
              {level}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        <label class="rc-switch-row">
          <Switch
            aria-label="Blocked"
            onCheckedChange={(checked) => blocked.set(checked)}
            class="rc-switch"
          >
            <SwitchThumb class="rc-switch-thumb" />
          </Switch>
          <span aria-hidden>Blocked</span>
        </label>
      </div>

      <div class="rc-history">
        <div class="rc-history-bar">
          <span class="rc-history-title">History</span>
          <kbd class="rc-kbd">{undoKeys()}</kbd>
          <button
            type="button"
            class="b-btn rc-icon-btn"
            aria-label="Undo"
            disabled={position === 0}
            onclick={() => seek(position - 1)}
          >
            <ArrowCounterClockwiseIcon size={15} weight="bold" aria-hidden />
          </button>
          <button
            type="button"
            class="b-btn rc-icon-btn"
            aria-label="Redo"
            disabled={position === entries.length}
            onclick={() => seek(position + 1)}
          >
            <ArrowClockwiseIcon size={15} weight="bold" aria-hidden />
          </button>
        </div>
        <ol class="rc-entries" aria-label="Changes">
          {!entries.length && (
            <li class="rc-entries-hint">
              Change the card, then press {undoKeys()}.
            </li>
          )}
          <li>
            <button
              type="button"
              class="rc-entry"
              data-applied=""
              aria-current={position === 0 || undefined}
              onclick={() => seek(0)}
            >
              Opened the card
            </button>
          </li>
          {entries.map((entry, index) => (
            <li key={entry.id}>
              <button
                type="button"
                class="rc-entry"
                data-applied={index < position || undefined}
                data-agent={entry.source === "agent" || undefined}
                aria-current={index + 1 === position || undefined}
                onclick={() => seek(index + 1)}
              >
                {describeEntry(entry)}
              </button>
            </li>
          ))}
        </ol>
        <div class="rc-suggest" data-staged={isStaged || undefined}>
          <SparkleIcon
            size={14}
            weight="fill"
            aria-hidden
            class="rc-suggest-icon"
          />
          {isStaged ? (
            <>
              <span class="rc-suggest-text">Agent moved it to Done.</span>
              <button
                type="button"
                class="b-btn"
                data-variant="ghost"
                onclick={discard}
              >
                Discard
              </button>
              <button
                type="button"
                class="b-btn"
                data-variant="primary"
                onclick={() => stagedAt.set(undefined)}
              >
                Keep
              </button>
            </>
          ) : (
            <>
              <span class="rc-suggest-text">Looks shipped. Close it out?</span>
              <button
                type="button"
                class="b-btn"
                disabled={status() === "Done" && priority() === "High"}
                onclick={suggest}
              >
                Preview
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* Command line */

const seededCommands = [
  "git status",
  "pnpm test --filter core",
  "deploy --env preview",
];

function respond(command: string) {
  const [name] = command.split(/\s+/);
  if (name === "git") {
    return "On branch main. Nothing to commit.";
  }
  if (name === "pnpm") {
    return "✓ 312 tests passed in 4.1s";
  }
  if (name === "deploy") {
    return command.includes("prod")
      ? "Queued build #483 → production"
      : "Queued build #483 → preview";
  }
  if (name === "help") {
    return "Try git, pnpm, deploy or clear.";
  }
  return `command not found: ${name}`;
}

function CommandLine() {
  let inputEl: HTMLInputElement | null = null;
  const commandsRef = atom<readonly string[]>(seededCommands, {
    snapshot: false,
  });
  const lines = atom([
    {
      id: 0,
      command: "deploy --env preview",
      output: respond("deploy --env preview"),
    },
  ]);
  const history = atom.lazy(() =>
    createInputHistory({
      entries: () => commandsRef(),
      read: () => inputEl?.value ?? "",
      write: (value) => {
        if (inputEl) {
          inputEl.value = value;
        }
      },
    })
  );

  const run = () => {
    const field = inputEl;
    const command = field?.value.trim();
    if (!field || !command) {
      return;
    }
    field.value = "";
    commandsRef.set([...commandsRef(), command]);
    if (command === "clear") {
      lines.set([]);
      return;
    }
    lines.update((current) =>
      [
        ...current,
        { id: commandsRef().length, command, output: respond(command) },
      ].slice(-3)
    );
  };

  return (
    <div class="rc-term">
      <div class="rc-term-bar" aria-hidden>
        <span class="rc-term-dots">
          <i />
          <i />
          <i />
        </span>
        <span>~/atlas</span>
      </div>
      <ol class="rc-term-log" aria-live="polite" aria-label="Output">
        {lines().map((line) => (
          <li key={line.id}>
            <span class="rc-term-echo">
              <span class="rc-term-prompt" aria-hidden>
                ›
              </span>
              {line.command}
            </span>
            <span class="rc-term-out">{line.output}</span>
          </li>
        ))}
      </ol>
      <div class="rc-term-input">
        <span class="rc-term-prompt" aria-hidden>
          ›
        </span>
        <input
          ref={(el) => {
            inputEl = el;
          }}
          type="text"
          aria-label="Command"
          placeholder="Type a command"
          autocomplete="off"
          {...{ autocapitalize: "off" }}
          spellcheck={false}
          class="rc-term-field"
          onkeydown={(event) => {
            if (history().keydown(event)) {
              return;
            }
            if (event.key === "Enter" && !isComposing(event)) {
              event.preventDefault();
              run();
            }
          }}
        />
      </div>
      <p class="rc-term-hint" aria-hidden>
        <kbd>↑</kbd>
        <kbd>↓</kbd> history <kbd>⏎</kbd> run
      </p>
    </div>
  );
}

/* Activity feed */

const shownValue = (change: ObservedChange, value: unknown) =>
  typeof value === "boolean"
    ? value
      ? "on"
      : "off"
    : change.component === "slider" && typeof value === "number"
      ? quietTime(value)
      : String(value);

const quietTime = (hour: number) =>
  `${Math.floor(hour) % 24}:${hour % 1 ? "30" : "00"}`;

function ActivityFeed() {
  let rootEl: HTMLDivElement | null = null;
  const digestLabel = uid("digest");
  const changes = atom<(ObservedChange & { at: number })[]>([]);

  watch.once(() => {
    let count = 0;
    const timers = new Set<number>();
    const stop = observe(
      (change) => {
        changes.update((current) =>
          [{ ...change, at: ++count }, ...current].slice(0, 5)
        );
        const element = elementOf(change.ref);
        if (!element) {
          return;
        }
        element.setAttribute("data-rc-flash", "");
        const timer = window.setTimeout(() => {
          element.removeAttribute("data-rc-flash");
          timers.delete(timer);
        }, 700);
        timers.add(timer);
      },
      { within: () => rootEl }
    );
    return () => {
      stop();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  });

  return (
    <div
      class="rc-activity"
      ref={(el) => {
        rootEl = el;
      }}
    >
      <div class="rc-prefs">
        <div class="rc-pref">
          <span class="rc-pref-name" id={digestLabel}>
            Email digest
          </span>
          <Switch
            aria-labelledby={digestLabel}
            defaultChecked
            class="rc-switch"
          >
            <SwitchThumb class="rc-switch-thumb" />
          </Switch>
        </div>
        <div class="rc-pref">
          <span class="rc-pref-name">Send</span>
          <SegmentedControl
            aria-label="Send"
            defaultValue="Daily"
            class="rc-seg"
          >
            <SegmentedControlIndicator class="rc-seg-indicator" />
            <SegmentedControlItem value="Daily" class="rc-seg-item">
              Daily
            </SegmentedControlItem>
            <SegmentedControlItem value="Weekly" class="rc-seg-item">
              Weekly
            </SegmentedControlItem>
          </SegmentedControl>
        </div>
        <Slider
          defaultValue={21}
          min={18}
          max={24}
          step={0.5}
          format={quietTime}
          class="rc-quiet"
        >
          <div class="rc-pref">
            <span class="rc-pref-name">Quiet after</span>
            <SliderValue class="rc-quiet-value" />
          </div>
          <SliderControl class="rc-quiet-control">
            <SliderTrack class="rc-quiet-track">
              <SliderIndicator class="rc-quiet-fill" />
              <SliderThumb aria-label="Quiet after" class="rc-quiet-thumb" />
            </SliderTrack>
          </SliderControl>
        </Slider>
      </div>
      <div class="rc-feed">
        <span class="rc-feed-title">
          <span class="rc-feed-live" aria-hidden />
          Changes
        </span>
        {changes().length ? (
          <ol class="rc-feed-list">
            {changes().map((change) => (
              <li key={change.at} class="rc-feed-item">
                <span class="rc-feed-label">{change.label}</span>
                <span class="rc-feed-values">
                  <s>{shownValue(change, change.previous)}</s>
                  <span aria-label="to">→</span>
                  <strong>{shownValue(change, change.value)}</strong>
                </span>
                <span class="rc-feed-source">
                  {change.source} · {change.reason}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p class="rc-feed-empty">Change a setting.</p>
        )}
      </div>
    </div>
  );
}

export const tiles: Tile[] = [
  {
    id: "collections-release-history",
    title: "Scrub the release history.",
    blurb: "Arrow keys or a drag move through every version.",
    size: "wide",
    tone: "paper",
    Demo: ReleaseHistory,
  },
  {
    id: "collections-request-waterfall",
    title: "Read the request waterfall.",
    blurb:
      "Every request on one clock, with the ones it started tucked inside.",
    size: "large",
    tone: "white",
    Demo: RequestWaterfall,
  },
  {
    id: "collections-invoice-pages",
    title: "Page 4 of 212.",
    blurb:
      "The page list keeps its length, so nothing shifts under the pointer.",
    size: "tall",
    tone: "sky",
    Demo: Invoices,
  },
  {
    id: "collections-board-history",
    title: "Undo 'Moved card to Done'.",
    blurb:
      "Every change in words, from you or an agent, one step back at a time.",
    size: "large",
    tone: "butter",
    Demo: BoardHistory,
  },
  {
    id: "collections-command-recall",
    title: "Recall the last command.",
    blurb: "Arrow up brings it back, and leaves an IME alone.",
    size: "s",
    tone: "ink",
    Demo: CommandLine,
  },
  {
    id: "collections-activity-feed",
    title: "Watch what changed.",
    blurb: "One stream of every change, who made it and how.",
    size: "tall",
    tone: "sage",
    Demo: ActivityFeed,
  },
];
