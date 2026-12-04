import {
  animateIn,
  animateOut,
  announce,
  ariaKeyshortcuts,
  cellsToText,
  createCellRange,
  createChange,
  createFocusRecovery,
  createGridFocus,
  createPreview,
  createRovingFocus,
  createTypeahead,
  definePrimitive,
  formatShortcut,
  isRTL,
  isTypeaheadKey,
  keepFocus,
  labelOf,
  matchesShortcut,
  nearestInDirection,
  pageLocale,
  spatialMove,
  textToCells,
  toLocale,
  userLocale,
  type CellRange,
  type ChangeDetails,
  type GridCell,
} from "@ui-sdk/core";
import type { CalendarGridCell } from "@ui-sdk/core/calendar";
import {
  addDays,
  datePattern,
  daysBetween,
  firstDayOfWeek,
  formatDate,
  formatDateRange,
  monthGrid,
  monthNames,
  parseDate,
  weekdayNames,
} from "@ui-sdk/core/date";
import { formatNumber, numberFormatter } from "@ui-sdk/core/number";
import {
  fuzzyScore,
  matchRanges,
  matchSegments,
} from "@ui-sdk/core/text-match";
import { atom, watch } from "ilha";
import type { JSX } from "ilha/jsx-runtime";

import {
  Calendar,
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
} from "../../src/calendar.tsx";
import {
  CalendarDay as PickerDay,
  CalendarGrid as PickerGrid,
  CalendarHeading as PickerHeading,
  CalendarNext as PickerNext,
  CalendarPrevious as PickerPrevious,
  CalendarWeekday as PickerWeekday,
  CalendarWeekdays as PickerWeekdays,
  CalendarWeeks as PickerWeeks,
} from "../../src/calendar.tsx";
import {
  DatePicker,
  DatePickerContent,
  DatePickerHint,
  DatePickerInput,
  DatePickerTrigger,
} from "../../src/date-picker.tsx";
import { createParts } from "../../src/primitive.ts";
import { useShortcutHint } from "../../src/shortcuts.ts";
// Ported from vercel-labs/ui apps/docs/app/sink/tiles/language.tsx (Apache-2.0). React -> Ilha; behavior and styling unchanged.
import {
  ArrowCounterClockwiseIcon,
  ArrowsLeftRightIcon,
  BackspaceIcon,
  CalendarBlankIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CopyIcon,
  DesktopIcon,
  MagnifyingGlassIcon,
  MinusIcon,
  MoonIcon,
  PlusIcon,
  StarIcon,
  SunIcon,
  XIcon,
} from "../icons";
import type { Tile } from "../types";

let nextId = 0;
const uid = (p: string) => p + "-" + ++nextId;

/* Shared bits */

function Kbd({ children }: { children: JSX.Element }) {
  return <kbd class="lg-kbd">{children}</kbd>;
}

const subscribeMinute = (onChange: () => void) => {
  const id = setInterval(onChange, 1000);
  return () => clearInterval(id);
};
const thisMinute = () => Math.floor(Date.now() / 60_000) * 60_000;

/** The current minute, re-read every second. */
function useMinute() {
  const now = atom(thisMinute());
  watch.once(() => subscribeMinute(() => now.set(thisMinute())));
  return now;
}

function useUserLocale() {
  const locale = atom<string | undefined>(userLocale());
  return locale;
}

function useMedia(query: string) {
  const matches = atom(
    typeof matchMedia === "undefined" ? false : matchMedia(query).matches
  );
  watch.once(() => {
    const list = matchMedia(query);
    const onChange = () => matches.set(list.matches);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  });
  return matches;
}

function clockIn(zone: string, now: number | null, locale?: string) {
  if (now === null) {
    return { time: "--:--", offset: "" };
  }
  const parts = new Intl.DateTimeFormat(locale, {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "shortOffset",
  }).formatToParts(now);
  const time = parts
    .filter((part) => part.type !== "timeZoneName")
    .map((part) => part.value)
    .join("")
    .trim();
  return {
    time,
    offset: parts.find((part) => part.type === "timeZoneName")?.value ?? "",
  };
}

/* 1. Fuzzy city search */

const CITIES = [
  { name: "Santiago", country: "Chile", zone: "America/Santiago" },
  { name: "San Juan", country: "Puerto Rico", zone: "America/Puerto_Rico" },
  { name: "Santorini", country: "Greece", zone: "Europe/Athens" },
  { name: "Busan", country: "South Korea", zone: "Asia/Seoul" },
  { name: "Santa Marta", country: "Colombia", zone: "America/Bogota" },
  { name: "Saint Petersburg", country: "Russia", zone: "Europe/Moscow" },
  { name: "Kyoto", country: "Japan", zone: "Asia/Tokyo" },
  { name: "Reykjavík", country: "Iceland", zone: "Atlantic/Reykjavik" },
  { name: "São Paulo", country: "Brazil", zone: "America/Sao_Paulo" },
  { name: "Kraków", country: "Poland", zone: "Europe/Warsaw" },
  { name: "Marrakesh", country: "Morocco", zone: "Africa/Casablanca" },
  { name: "Tbilisi", country: "Georgia", zone: "Asia/Tbilisi" },
  { name: "Vancouver", country: "Canada", zone: "America/Vancouver" },
  { name: "Cape Town", country: "South Africa", zone: "Africa/Johannesburg" },
  { name: "Kathmandu", country: "Nepal", zone: "Asia/Kathmandu" },
  { name: "Hanoi", country: "Vietnam", zone: "Asia/Ho_Chi_Minh" },
  { name: "Auckland", country: "New Zealand", zone: "Pacific/Auckland" },
  { name: "Istanbul", country: "Türkiye", zone: "Europe/Istanbul" },
  { name: "Oaxaca", country: "Mexico", zone: "America/Mexico_City" },
  { name: "Tallinn", country: "Estonia", zone: "Europe/Tallinn" },
  { name: "Zanzibar", country: "Tanzania", zone: "Africa/Dar_es_Salaam" },
  { name: "Muscat", country: "Oman", zone: "Asia/Muscat" },
  { name: "Honolulu", country: "Hawaii", zone: "Pacific/Honolulu" },
  { name: "Montevideo", country: "Uruguay", zone: "America/Montevideo" },
];

const HQ = {
  name: "Vercel HQ",
  country: "San Francisco ▲",
  zone: "America/Los_Angeles",
};
const citiesFor = (query: string) => {
  const typed = query.trim().toLowerCase();
  return typed.length >= 3 && "vercel".startsWith(typed)
    ? [HQ, ...CITIES]
    : CITIES;
};

type MatchMode = "fuzzy" | "startsWith" | "contains";
const MODES: { value: MatchMode; label: string }[] = [
  { value: "fuzzy", label: "Fuzzy" },
  { value: "startsWith", label: "Starts with" },
  { value: "contains", label: "Contains" },
];

function CitySearch() {
  const query = atom("san");
  const mode = atom<MatchMode>("fuzzy");
  const active = atom(0);
  const picked = atom("Kyoto");
  const now = useMinute();
  const id = uid("city");
  const locale = useUserLocale();

  const results = citiesFor(query())
    .map((city) => ({
      city,
      score: fuzzyScore(city.name, query()),
      ranges: matchRanges(city.name, query(), mode()),
    }))
    .filter(({ score, ranges }) =>
      !query() ? true : mode() === "fuzzy" ? score > 0 : ranges.length > 0
    )
    .sort((a, b) => b.score - a.score)
    .slice(0, 7);

  const pickedCity = [HQ, ...CITIES].find((city) => city.name === picked());
  const pickedClock = pickedCity
    ? clockIn(pickedCity.zone, now(), locale())
    : null;

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const by = event.key === "ArrowDown" ? 1 : -1;
      active.update((index) =>
        Math.max(0, Math.min(results.length - 1, index + by))
      );
    } else if (event.key === "Enter" && results[active()]) {
      event.preventDefault();
      picked.set(results[active()].city.name);
    }
  }

  return (
    <div class="lg-find">
      <div class="lg-find-top">
        <div class="lg-find-modes" role="group" aria-label="Match mode">
          {MODES.map((option) => (
            <button
              key={option.value}
              type="button"
              class="lg-find-mode"
              aria-pressed={mode() === option.value}
              onclick={() => {
                mode.set(option.value);
                active.set(0);
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
        {pickedClock && (
          <p class="lg-find-picked" aria-live="polite">
            Next stop <strong>{picked()}</strong>{" "}
            <span>{pickedClock.time}</span>
          </p>
        )}
      </div>
      <label class="lg-find-field">
        <MagnifyingGlassIcon size={16} weight="bold" aria-hidden />
        <input
          class="lg-find-input"
          role="combobox"
          aria-label="Search cities"
          aria-expanded="true"
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={
            results[active()] ? `${id}-${active()}` : undefined
          }
          value={query()}
          spellcheck={false}
          oninput={(event) => {
            query.set(event.currentTarget.value);
            active.set(0);
          }}
          onkeydown={onKeyDown}
        />
        <span class="lg-find-count">
          {results.length} of {CITIES.length}
        </span>
      </label>
      <ul
        class="lg-find-list"
        role="listbox"
        id={`${id}-list`}
        aria-label="Cities"
      >
        {results.map(({ city, score, ranges }, index) => {
          const clock = clockIn(city.zone, now(), locale());
          return (
            <li
              key={city.name}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === active()}
              class="lg-find-row"
              data-highlighted={index === active() ? "" : undefined}
              onpointermove={() => active.set(index)}
              onclick={() => picked.set(city.name)}
            >
              <span class="lg-find-name">
                {matchSegments(city.name, ranges).map((segment, key) =>
                  segment.match ? (
                    <mark key={key}>{segment.text}</mark>
                  ) : (
                    <span key={key}>{segment.text}</span>
                  )
                )}
                <span class="lg-find-country">{city.country}</span>
              </span>
              <span
                class="lg-find-score"
                aria-hidden
                style={{ "--score": score }}
              />
              <span class="lg-find-time">
                {clock.time}
                <small>{clock.offset}</small>
              </span>
            </li>
          );
        })}
        {!results.length && (
          <li class="lg-find-empty">No city matches “{query()}”.</li>
        )}
      </ul>
    </div>
  );
}

/* 2. Typeahead: a currency list */

const currencyList = definePrimitive({
  name: "lg-currencies",
  state: () => ({
    focused: null as string | null,
    chosen: null as string | null,
  }),
  api: (context) => {
    const roving = createRovingFocus(context, { slot: "item", key: "focused" });
    const typeahead = createTypeahead();
    return {
      roving,
      choose: (code: string) => context.store.set({ chosen: code }),
      keydown(event: KeyboardEvent, el: HTMLElement) {
        if (
          event.defaultPrevented ||
          roving.keydown(event, el) ||
          !isTypeaheadKey(event)
        ) {
          return;
        }
        if (event.key === " " && typeahead.active()) {
          event.preventDefault();
        }
        const items = roving.items();
        const index = typeahead(
          event.key,
          items.map((item) => labelOf(item.el)),
          items.findIndex((item) => item.el === el)
        );
        if (index !== -1) {
          roving.focus(items[index].key);
        }
      },
    };
  },
  slots: (slot) => ({
    root: slot({ attrs: () => ({ role: "listbox" }) }),
    item: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, part) => ({
        type: "button",
        role: "option",
        "aria-selected": String(state.chosen === part.key),
        tabindex: part.api.roving.tabIndex(state, part),
      }),
      press: ({ api, key }) => api.choose(key),
      on: {
        keydown: (event, { el, api }) => {
          if (el) {
            api.keydown(event, el);
          }
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
});

const { Root: CurrencyList, Item: CurrencyItem } = createParts(currencyList, {
  root: "div",
  item: "button",
});

const CURRENCIES = [
  ["Argentine peso", "ARS"],
  ["Bulgarian lev", "BGN"],
  ["Danish krone", "DKK"],
  ["Hungarian forint", "HUF"],
  ["Indian rupee", "INR"],
  ["Japanese yen", "JPY"],
  ["Korean won", "KRW"],
  ["Norwegian krone", "NOK"],
  ["Polish złoty", "PLN"],
  ["Singapore dollar", "SGD"],
  ["Swedish krona", "SEK"],
  ["Swiss franc", "CHF"],
  ["Thai baht", "THB"],
  ["Turkish lira", "TRY"],
];

function Typeahead() {
  return (
    <div class="lg-ta">
      <CurrencyList class="lg-ta-list" aria-label="Currencies">
        {CURRENCIES.map(([name, code]) => (
          <CurrencyItem key={code} value={code} class="lg-ta-item">
            <span>{name}</span>
            <span class="lg-ta-code" aria-hidden="true">
              {code}
            </span>
          </CurrencyItem>
        ))}
      </CurrencyList>
      <p class="lg-hint">
        Focus the list, type <Kbd>S</Kbd>
        <Kbd>W</Kbd>
        <Kbd>I</Kbd>
      </p>
    </div>
  );
}

/* 3. Roving focus: a number format picker */

const formatPicker = definePrimitive({
  name: "lg-number-format",
  options: { defaultFormat: "string" },
  state: (options: { defaultFormat?: string }) => ({
    format: options.defaultFormat ?? "en-US",
    focused: null as string | null,
  }),
  api: (context) => {
    const roving = createRovingFocus(context, {
      slot: "option",
      key: "focused",
      orientation: () => "horizontal",
      loop: () => true,
      remember: false,
      preferred: (item) => item.key === context.store.get().format,
      claims: (state, item) => item.key === state.format,
    });
    return {
      roving,
      select: (format: string) => context.store.set({ format }),
      keydown(event: KeyboardEvent, el: HTMLElement) {
        const moved = roving.keydown(event, el);
        if (moved) {
          context.store.set({ format: moved.key });
        }
      },
    };
  },
  slots: (slot) => ({
    root: slot<object, { format: string }>({
      state: (state) => ({ format: state.format }),
    }),
    group: slot({ attrs: () => ({ role: "radiogroup" }) }),
    option: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, part) => ({
        type: "button",
        role: "radio",
        "aria-checked": String(state.format === part.key),
        "data-checked": state.format === part.key ? "" : undefined,
        tabindex: part.api.roving.tabIndex(state, part),
      }),
      press: ({ api, key }) => api.select(key),
      on: {
        keydown: (event, { el, api }) => {
          if (el) {
            api.keydown(event, el);
          }
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
});

const {
  Root: FormatRoot,
  Group: FormatGroup,
  Option: FormatOption,
} = createParts(formatPicker, { root: "div", group: "div", option: "button" });

const FORMATS = [
  {
    value: "en-US",
    label: "US",
    name: "United States",
    currency: "USD",
    rule: "Commas, then a point",
  },
  {
    value: "de-DE",
    label: "DE",
    name: "Germany",
    currency: "EUR",
    rule: "Points, then a comma",
  },
  {
    value: "fr-FR",
    label: "FR",
    name: "France",
    currency: "EUR",
    rule: "Thin spaces, then a comma",
  },
  {
    value: "en-IN",
    label: "IN",
    name: "India",
    currency: "INR",
    rule: "Lakh and crore grouping",
  },
  {
    value: "de-CH",
    label: "CH",
    name: "Switzerland",
    currency: "CHF",
    rule: "Apostrophes, then a point",
  },
];

function NumberFormats() {
  return (
    <FormatRoot class="lg-nf">
      {({ format }) => {
        const current =
          FORMATS.find((item) => item.value === format) ?? FORMATS[0];
        const amount = formatNumber(1234567.89, current.value, {
          style: "currency",
          currency: current.currency,
        });
        return (
          <>
            <p class="lg-nf-amount">{amount}</p>
            <p class="lg-nf-rule">{current.rule}</p>
            <FormatGroup class="lg-nf-group" aria-label="Number format">
              {FORMATS.map((item) => (
                <FormatOption
                  key={item.value}
                  value={item.value}
                  aria-label={item.name}
                  class="lg-nf-option"
                >
                  {item.label}
                </FormatOption>
              ))}
            </FormatGroup>
          </>
        );
      }}
    </FormatRoot>
  );
}

/* 4. Grid focus: a seat map */

const SEAT_ROWS = 12;
const FIRST_ROW = 10;
const SEAT_LETTERS = ["A", "B", "C", "D", "E", "F"];
const TAKEN = new Set([
  "0:0",
  "0:1",
  "1:4",
  "1:5",
  "2:2",
  "3:0",
  "3:5",
  "4:3",
  "4:4",
  "5:1",
  "5:2",
  "6:4",
  "7:0",
  "7:3",
  "8:5",
  "9:2",
  "9:3",
  "10:1",
  "10:5",
  "11:0",
  "11:4",
]);
const seatName = (row: number, col: number) =>
  `${row + FIRST_ROW}${SEAT_LETTERS[col]}`;
const seatKind = (col: number) =>
  col === 0 || col === 5
    ? "Window"
    : col === 2 || col === 3
      ? "Aisle"
      : "Middle";

const seatMap = definePrimitive({
  name: "lg-seat-map",
  // The tab stop starts on the chosen seat; left null, it would sit on 10A, which is taken.
  state: () => ({
    active: { row: 4, col: 2 } as GridCell | null,
    seat: { row: 4, col: 2 } as GridCell | null,
  }),
  api: (context) => {
    const grid = createGridFocus(context, {
      key: "active",
      rows: () => SEAT_ROWS,
      cols: () => SEAT_LETTERS.length,
      disabled: (cell) => TAKEN.has(`${cell.row}:${cell.col}`),
    });
    return {
      grid,
      choose(cell: GridCell) {
        if (!TAKEN.has(`${cell.row}:${cell.col}`)) {
          context.store.set({ seat: { row: cell.row, col: cell.col } });
        }
      },
    };
  },
  slots: (slot) => ({
    root: slot<object, { seat: GridCell | null }>({
      state: (state) => ({ seat: state.seat }),
    }),
    cabin: slot({ attrs: () => ({ role: "grid" }) }),
    seat: slot<{ row: number; col: number }>({
      // Declaring `id` makes it the part's key, so each cell is its own part.
      props: { id: "string", row: "number", col: "number" },
      attrs: (state, { props, api }) => {
        const taken = TAKEN.has(`${props.row}:${props.col}`);
        const mine =
          state.seat?.row === props.row && state.seat?.col === props.col;
        return {
          type: "button",
          role: "gridcell",
          tabindex: api.grid.tabIndex(state, props),
          "aria-selected": String(mine),
          "aria-disabled": taken ? "true" : undefined,
          "aria-label": `Seat ${seatName(props.row, props.col)}, ${seatKind(props.col)}${taken ? ", taken" : ""}`,
          "data-taken": taken ? "" : undefined,
          "data-mine": mine ? "" : undefined,
          "data-active": api.grid.isActive(state, props) ? "" : undefined,
        };
      },
      press: ({ api, props }) => api.choose(props),
      on: {
        keydown: (event, { api }) => {
          api.grid.keydown(event);
        },
        pointerdown: (event, { api, props }) => {
          api.grid.focus(props, { reason: "item-press", event });
        },
      },
      bind: (el, { api, props }) => api.grid.bind(el, props),
    }),
  }),
});

const {
  Root: SeatRoot,
  Cabin: SeatCabin,
  Seat,
} = createParts(seatMap, { root: "div", cabin: "div", seat: "button" });

function Seats() {
  return (
    <SeatRoot class="lg-seats">
      {({ seat }) => (
        <>
          <div class="lg-seats-head">
            <p class="lg-seats-flight">AY 131</p>
            <p class="lg-seats-route">Helsinki → Singapore</p>
          </div>
          <div class="lg-seats-letters" aria-hidden="true">
            <span />
            {SEAT_LETTERS.map((letter) => (
              <span key={letter}>{letter}</span>
            ))}
          </div>
          <SeatCabin class="lg-seats-cabin" aria-label="Cabin seats">
            {Array.from({ length: SEAT_ROWS }, (_, row) => (
              <div key={row} role="row" class="lg-seats-row">
                <span class="lg-seats-num" aria-hidden="true">
                  {row + FIRST_ROW}
                </span>
                {SEAT_LETTERS.map((letter, col) => (
                  <Seat
                    key={letter}
                    id={`lg-seat-${row}-${col}`}
                    row={row}
                    col={col}
                    class="lg-seat"
                  />
                ))}
              </div>
            ))}
          </SeatCabin>
          <div class="lg-seats-foot">
            <p class="lg-seats-pick">
              {seat ? (
                <>
                  <strong>{seatName(seat.row, seat.col)}</strong>{" "}
                  {seatKind(seat.col)}
                </>
              ) : (
                "Choose a seat"
              )}
            </p>
            <p class="lg-hint">
              <Kbd>←</Kbd>
              <Kbd>→</Kbd>
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> then <Kbd>Enter</Kbd>
            </p>
          </div>
        </>
      )}
    </SeatRoot>
  );
}

/* 5. Cell range: a trip budget sheet */

const SHEET_COLS = ["A", "B", "C", "D"];
const SHEET_START = [
  ["Stop", "Nights", "Hotel €", "Meals €"],
  ["Porto", "3", "276", "144"],
  ["Bologna", "2", "236", "122"],
  ["Ljubljana", "2", "172", "78"],
  ["Split", "4", "416", "220"],
];

type SheetState = {
  active: GridCell | null;
  range: CellRange | null;
  cells: string[][];
  note: string;
};

function sheetBounds(state: SheetState) {
  const { range, active } = state;
  if (range) {
    return {
      top: Math.min(range.anchor.row, range.end.row),
      bottom: Math.max(range.anchor.row, range.end.row),
      left: Math.min(range.anchor.col, range.end.col),
      right: Math.max(range.anchor.col, range.end.col),
    };
  }
  return active
    ? {
        top: active.row,
        bottom: active.row,
        left: active.col,
        right: active.col,
      }
    : null;
}

const sheet = definePrimitive({
  name: "lg-sheet",
  state: (): SheetState => ({
    active: null,
    range: { anchor: { row: 1, col: 2 }, end: { row: 3, col: 3 } },
    cells: SHEET_START.map((row) => [...row]),
    note: "",
  }),
  api: (context) => {
    const rows = () => context.store.get().cells.length;
    const cols = () => SHEET_COLS.length;
    const grid = createGridFocus(context, { key: "active", rows, cols });
    const range = createCellRange(context, { key: "range", grid, rows, cols });
    return {
      grid,
      range,
      copy(event: ClipboardEvent) {
        const state = context.store.get();
        const text = range.text(state, ({ row, col }) => state.cells[row][col]);
        if (!text) {
          return;
        }
        event.preventDefault();
        event.clipboardData?.setData("text/plain", text);
        context.store.set({ note: `Copied ${text.split("\n").length} rows` });
      },
      paste(event: ClipboardEvent) {
        const rowsIn = textToCells(
          event.clipboardData?.getData("text/plain") ?? ""
        );
        const state = context.store.get();
        const bounds = range.bounds(state);
        if (!rowsIn.length || !bounds) {
          return;
        }
        event.preventDefault();
        const cells = state.cells.map((row) => [...row]);
        let bottom = bounds.top;
        let right = bounds.left;
        rowsIn.forEach((row, i) =>
          row.forEach((value, j) => {
            const r = bounds.top + i;
            const c = bounds.left + j;
            if (r >= cells.length || c >= SHEET_COLS.length) {
              return;
            }
            cells[r][c] = value;
            bottom = Math.max(bottom, r);
            right = Math.max(right, c);
          })
        );
        context.store.set({ cells, note: "Pasted into the sheet" });
        range.select({
          anchor: { row: bounds.top, col: bounds.left },
          end: { row: bottom, col: right },
        });
      },
      copySheet() {
        const text = cellsToText(context.store.get().cells);
        navigator.clipboard?.writeText(text).catch(() => undefined);
        context.store.set({ note: `Sheet copied, ${text.length} characters` });
      },
      reset() {
        context.store.set({
          cells: SHEET_START.map((row) => [...row]),
          note: "",
        });
      },
    };
  },
  slots: (slot) => ({
    root: slot<
      object,
      { label: string; sum: number; count: number; note: string }
    >({
      state: (state) => {
        const b = sheetBounds(state);
        if (!b) {
          return { label: "–", sum: 0, count: 0, note: state.note };
        }
        let sum = 0;
        let count = 0;
        for (let r = b.top; r <= b.bottom; r++) {
          for (let c = b.left; c <= b.right; c++) {
            const value = Number(state.cells[r][c]);
            if (r > 0 && state.cells[r][c] !== "" && Number.isFinite(value)) {
              sum += value;
              count++;
            }
          }
        }
        const from = `${SHEET_COLS[b.left]}${b.top + 1}`;
        const to = `${SHEET_COLS[b.right]}${b.bottom + 1}`;
        return {
          label: from === to ? from : `${from}:${to}`,
          sum,
          count,
          note: state.note,
        };
      },
    }),
    board: slot({
      attrs: () => ({ role: "grid" }),
      on: {
        copy: (event, { api }) => api.copy(event),
        paste: (event, { api }) => api.paste(event),
      },
    }),
    cell: slot<{ row: number; col: number }, { text: string }>({
      // Declaring `id` makes it the part's key, so each cell is its own part.
      props: { id: "string", row: "number", col: "number" },
      state: (state, { props }) => ({
        text: state.cells[props.row]?.[props.col] ?? "",
      }),
      attrs: (state, { props, api }) => {
        const text = state.cells[props.row]?.[props.col] ?? "";
        return {
          role: "gridcell",
          tabindex: api.grid.tabIndex(state, props),
          ...api.range.cellAttrs(state, props),
          "data-head": props.row === 0 ? "" : undefined,
          "data-number": props.row > 0 && /^-?\d/.test(text) ? "" : undefined,
          "data-active": api.grid.isActive(state, props) ? "" : undefined,
        };
      },
      on: {
        keydown: (event, { api }) => {
          api.range.keydown(event);
        },
        pointerdown: (event, { api, props }) =>
          api.range.pointerdown(event, props),
      },
      bind: (el, { api, props }) => api.range.bind(el, props),
    }),
    copy: slot({
      attrs: () => ({ type: "button" }),
      press: ({ api }) => api.copySheet(),
    }),
    reset: slot({
      attrs: () => ({ type: "button" }),
      press: ({ api }) => api.reset(),
    }),
  }),
});

const {
  Root: SheetRoot,
  Board: SheetBoard,
  Cell: SheetCell,
  Copy: SheetCopy,
  Reset: SheetReset,
} = createParts(sheet, {
  root: "div",
  board: "div",
  cell: "div",
  copy: "button",
  reset: "button",
});

function Sheet() {
  return (
    <SheetRoot class="lg-sheet">
      {({ label, sum, count, note }) => (
        <>
          <div class="lg-sheet-main">
            <div class="lg-sheet-letters" aria-hidden="true">
              <span />
              {SHEET_COLS.map((letter) => (
                <span key={letter}>{letter}</span>
              ))}
            </div>
            <SheetBoard class="lg-sheet-board" aria-label="Trip budget">
              {SHEET_START.map((_, row) => (
                <div key={row} role="row" class="lg-sheet-row">
                  <span class="lg-sheet-num" aria-hidden="true">
                    {row + 1}
                  </span>
                  {SHEET_COLS.map((letter, col) => (
                    <SheetCell
                      key={letter}
                      id={`lg-cell-${row}-${col}`}
                      row={row}
                      col={col}
                      class="lg-sheet-cell"
                    >
                      {({ text }) => text}
                    </SheetCell>
                  ))}
                </div>
              ))}
            </SheetBoard>
            <p class="lg-hint lg-sheet-hint">
              <Kbd>Shift</Kbd>+<Kbd>arrows</Kbd> select, copy or paste
            </p>
          </div>
          <aside class="lg-sheet-side" aria-live="polite">
            <p class="lg-sheet-ref">{label}</p>
            <dl class="lg-sheet-stats">
              <div>
                <dt>Sum</dt>
                <dd>{formatNumber(sum, "en-GB")}</dd>
              </div>
              <div>
                <dt>Count</dt>
                <dd>{count}</dd>
              </div>
            </dl>
            <p class="lg-sheet-note">
              {note || "Tab-separated, like any sheet"}
            </p>
            <div class="lg-sheet-actions">
              <SheetCopy class="b-btn lg-sheet-btn">
                <CopyIcon size={14} weight="bold" aria-hidden />
                Copy all
              </SheetCopy>
              <SheetReset
                class="b-btn lg-sheet-btn"
                data-variant="ghost"
                aria-label="Reset sheet"
              >
                <ArrowCounterClockwiseIcon
                  size={14}
                  weight="bold"
                  aria-hidden
                />
              </SheetReset>
            </div>
          </aside>
        </>
      )}
    </SheetRoot>
  );
}

/* 6. Calendar: a range for a stay */

function CalendarMonth({ offset }: { offset: number }) {
  return (
    <CalendarGrid offset={offset} class="lg-cal-grid">
      <CalendarWeekdays>
        {(index) => <CalendarWeekday index={index} class="lg-cal-weekday" />}
      </CalendarWeekdays>
      <CalendarWeeks>
        {(cell) => <CalendarDay value={cell.date} class="lg-cal-day" />}
      </CalendarWeeks>
    </CalendarGrid>
  );
}

function Stay() {
  const range = atom<[string, string] | null>(["2026-11-12", "2026-11-16"]);
  const narrow = useMedia("(max-width: 640px)");
  const nights = range() ? daysBetween(range()![0], range()![1]) : 0;
  return (
    <div class="lg-stay">
      <Calendar
        mode="range"
        months={narrow() ? 1 : 2}
        locale="en-GB"
        weekStartsOn={0}
        weekdayFormat="narrow"
        fixedWeeks={false}
        defaultMonth="2026-11"
        value={range()}
        onValueChange={(value) =>
          range.set(
            Array.isArray(value) && value.length === 2
              ? [value[0], value[1]]
              : null
          )
        }
        class="lg-cal"
      >
        <div class="lg-cal-head">
          <CalendarPrevious class="lg-cal-nav" aria-label="Previous month">
            <CaretLeftIcon size={14} weight="bold" aria-hidden />
          </CalendarPrevious>
          <CalendarHeading class="lg-cal-heading" />
          <CalendarNext class="lg-cal-nav" aria-label="Next month">
            <CaretRightIcon size={14} weight="bold" aria-hidden />
          </CalendarNext>
        </div>
        <div class="lg-cal-months">
          <CalendarMonth offset={0} />
          {!narrow() && <CalendarMonth offset={1} />}
        </div>
      </Calendar>
      <div class="lg-stay-sum" aria-live="polite">
        <p class="lg-stay-place">Alfama, Lisbon</p>
        <p class="lg-stay-nights">
          {nights}
          <span>{nights === 1 ? " night" : " nights"}</span>
        </p>
        {/* Server and browser ICU space a range differently, like "12 – 16" and "12–16". */}
        <p class="lg-stay-dates">
          {range()
            ? formatDateRange(range()![0], range()![1], "en-GB")
            : "Pick check-in, then check-out"}
        </p>
      </div>
    </div>
  );
}

/* 7. Date Picker */

function Departure() {
  const labelId = uid("dp");
  return (
    <DatePicker locale="de-CH" defaultValue="2026-12-18" class="lg-dp">
      <p class="lg-dp-label" id={labelId}>
        Train from Zürich
      </p>
      <div class="lg-dp-field">
        <DatePickerInput aria-labelledby={labelId} class="lg-dp-input" />
        <DatePickerTrigger class="lg-dp-trigger" aria-label="Open calendar">
          <CalendarBlankIcon size={16} weight="bold" aria-hidden />
        </DatePickerTrigger>
      </div>
      <DatePickerHint class="lg-dp-hint">
        {(state) => `Type it like ${state.example}`}
      </DatePickerHint>
      <DatePickerContent class="b-pop lg-dp-pop">
        <div class="lg-cal-head">
          <PickerPrevious class="lg-cal-nav" aria-label="Previous month">
            <CaretLeftIcon size={16} weight="bold" aria-hidden />
          </PickerPrevious>
          <PickerHeading class="lg-cal-heading" />
          <PickerNext class="lg-cal-nav" aria-label="Next month">
            <CaretRightIcon size={16} weight="bold" aria-hidden />
          </PickerNext>
        </div>
        <PickerGrid class="lg-cal-grid">
          <PickerWeekdays>
            {(index: number) => (
              <PickerWeekday index={index} class="lg-cal-weekday" />
            )}
          </PickerWeekdays>
          <PickerWeeks>
            {(cell: CalendarGridCell) => (
              <PickerDay value={cell.date} class="lg-cal-day lg-dp-day" />
            )}
          </PickerWeeks>
        </PickerGrid>
      </DatePickerContent>
    </DatePicker>
  );
}

/* 8. Typing a date */

const PARSE_LOCALES = ["en-US", "de-DE", "fr-FR", "ko-KR"];

function ParseDate() {
  const locale = atom("en-US");
  const text = atom("03.04.2027");
  const id = uid("parse");
  const iso = parseDate(text(), locale(), { referenceDate: "2026-11-02" });
  const pattern = datePattern(locale());
  return (
    <div class="lg-parse">
      <div class="lg-parse-locales" role="group" aria-label="Locale">
        {PARSE_LOCALES.map((tag) => (
          <button
            key={tag}
            type="button"
            class="lg-parse-locale"
            aria-pressed={tag === locale()}
            onclick={() => locale.set(tag)}
          >
            {tag}
          </button>
        ))}
      </div>
      <label class="b-label" for={id}>
        Return flight
      </label>
      <input
        id={id}
        class="b-input lg-parse-input"
        value={text()}
        placeholder={pattern.placeholder}
        spellcheck={false}
        aria-describedby={`${id}-out`}
        oninput={(event) => text.set(event.currentTarget.value)}
      />
      <p
        class="lg-parse-out"
        id={`${id}-out`}
        aria-live="polite"
        data-invalid={iso ? undefined : ""}
      >
        {iso ? (
          <>
            <code>{iso}</code>
            <span>
              {formatDate(iso, locale(), {
                weekday: "short",
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </span>
          </>
        ) : (
          <span>Not a date in {pattern.placeholder}</span>
        )}
      </p>
    </div>
  );
}

/* 9. Month grids in three places */

const WEEK_PLACES = [
  { city: "New York", locale: "en-US" },
  { city: "Berlin", locale: "de-DE" },
  { city: "Cairo", locale: "ar-EG" },
];
const WEEK_MONTH = "2026-12-01";

function Weeks() {
  const place = atom(WEEK_PLACES[1]);
  const { locale } = place();
  const first = firstDayOfWeek(locale);
  const weeks = monthGrid(WEEK_MONTH, {
    weekStartsOn: first,
    fixedWeeks: false,
  });
  const names = weekdayNames(locale, "narrow", first);
  const digits = numberFormatter(locale);
  const rtl = locale.startsWith("ar");
  return (
    <div class="lg-weeks">
      <div class="lg-weeks-places" role="group" aria-label="Place">
        {WEEK_PLACES.map((item) => (
          <button
            key={item.city}
            type="button"
            class="lg-weeks-place"
            aria-pressed={item === place()}
            onclick={() => place.set(item)}
          >
            {item.city}
          </button>
        ))}
      </div>
      <div class="lg-weeks-cal" lang={locale} dir={rtl ? "rtl" : "ltr"}>
        <div class="lg-weeks-top">
          <p class="lg-weeks-month">
            {monthNames(locale)[11]}{" "}
            {new Intl.DateTimeFormat(locale, { year: "numeric" }).format(
              new Date(2026, 11, 1)
            )}
          </p>
          <p class="lg-weeks-start" lang="en" dir="ltr">
            Starts {weekdayNames("en-US", "long")[first]}
          </p>
        </div>
        <table class="lg-weeks-grid">
          <thead>
            <tr>
              {names.map((name, index) => (
                <th key={index} scope="col">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week[0]}>
                {week.map((date) => (
                  <td
                    key={date}
                    data-outside={date.slice(5, 7) !== "12" ? "" : undefined}
                  >
                    {digits.format(Number(date.slice(8)))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* 10. A stepper primitive with date math */

type StepperReason = "increment-press" | "decrement-press" | "keyboard";
type StepperOptions = {
  value?: number;
  defaultValue?: number;
  min?: number;
  max?: number;
  onValueChange?: (
    value: number,
    details: ChangeDetails<StepperReason>
  ) => void;
};

const stepper = definePrimitive({
  name: "lg-stepper",
  options: {
    value: "number",
    defaultValue: "number",
    min: "number",
    max: "number",
    onValueChange: "callback",
  },
  controlled: ["value"],
  state: (options: StepperOptions) => ({
    value: options.value ?? options.defaultValue ?? 1,
    min: options.min ?? 1,
    max: options.max ?? 99,
  }),
  sync: (options) => ({
    ...(options.value === undefined ? {} : { value: options.value }),
    min: options.min ?? 1,
    max: options.max ?? 99,
  }),
  api: (context) => {
    const change = createChange(context);
    function set(next: number, reason: StepperReason, event?: Event) {
      const { min, max, value } = context.store.get();
      const clamped = Math.min(max, Math.max(min, next));
      return clamped !== value && change("value", clamped, { reason, event });
    }
    return {
      set,
      step: (by: number, event?: Event) =>
        set(
          context.store.get().value + by,
          by > 0 ? "increment-press" : "decrement-press",
          event
        ),
      keydown(event: KeyboardEvent) {
        const { value, min, max } = context.store.get();
        const next = (
          {
            ArrowUp: value + 1,
            ArrowDown: value - 1,
            PageUp: value + 7,
            PageDown: value - 7,
            Home: min,
            End: max,
          } as Record<string, number>
        )[event.key];
        if (next === undefined) {
          return;
        }
        event.preventDefault();
        set(next, "keyboard", event);
      },
    };
  },
  slots: (slot) => ({
    root: slot({ attrs: () => ({ role: "group" }) }),
    count: slot<object, { value: number }>({
      state: (state) => ({ value: state.value }),
      attrs: (state) => ({
        role: "spinbutton",
        tabindex: "0",
        "aria-valuenow": String(state.value),
        "aria-valuemin": String(state.min),
        "aria-valuemax": String(state.max),
      }),
      on: { keydown: (event, { api }) => api.keydown(event) },
    }),
    decrement: slot({
      attrs: (state) => ({
        type: "button",
        tabindex: "-1",
        "aria-disabled": state.value <= state.min ? "true" : undefined,
        "data-disabled": state.value <= state.min ? "" : undefined,
      }),
      press: ({ api }, event) => api.step(-1, event),
    }),
    increment: slot({
      attrs: (state) => ({
        type: "button",
        tabindex: "-1",
        "aria-disabled": state.value >= state.max ? "true" : undefined,
        "data-disabled": state.value >= state.max ? "" : undefined,
      }),
      press: ({ api }, event) => api.step(1, event),
    }),
  }),
  agent: { actions: ["set"] },
});

const {
  Root: StepperRoot,
  Count: StepperCount,
  Decrement: StepperDecrement,
  Increment: StepperIncrement,
} = createParts(stepper, {
  root: "div",
  count: "output",
  decrement: "button",
  increment: "button",
});

const ARRIVAL = "2026-10-03";

function Nights() {
  const days = atom(30);
  const leave = addDays(ARRIVAL, days());
  const short = (date: string) =>
    formatDate(date, "en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  return (
    <div class="lg-nights">
      <p class="lg-nights-label">Days in the Schengen area</p>
      <StepperRoot
        value={days()}
        onValueChange={(value) => days.set(value)}
        min={1}
        max={90}
        aria-label="Schengen days"
        class="lg-stepper"
      >
        <StepperDecrement class="lg-stepper-btn" aria-label="One day fewer">
          <MinusIcon size={16} weight="bold" aria-hidden />
        </StepperDecrement>
        <StepperCount
          class="lg-stepper-count"
          aria-label="Days"
          aria-valuetext={`${days()} days`}
        >
          {({ value }) => value}
        </StepperCount>
        <StepperIncrement class="lg-stepper-btn" aria-label="One day more">
          <PlusIcon size={16} weight="bold" aria-hidden />
        </StepperIncrement>
      </StepperRoot>
      <p class="lg-nights-out">
        In {short(ARRIVAL)} <span aria-hidden="true">→</span> out {short(leave)}
      </p>
    </div>
  );
}

/* 11. A star rating primitive */

type RatingReason = "item-press" | "list-navigation";
type RatingOptions = {
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number, details: ChangeDetails<RatingReason>) => void;
};

const rating = definePrimitive({
  name: "lg-rating",
  options: {
    value: "number",
    defaultValue: "number",
    onValueChange: "callback",
  },
  controlled: ["value"],
  state: (options: RatingOptions) => ({
    value: options.value ?? options.defaultValue ?? 0,
    preview: null as string | null,
    focused: null as string | null,
  }),
  sync: (options) =>
    options.value === undefined ? {} : { value: options.value },
  api: (context) => {
    const change = createChange(context);
    const rate = (value: number, event?: Event) =>
      change("value", value, { reason: "item-press", event });
    const roving = createRovingFocus(context, {
      slot: "star",
      key: "focused",
      remember: false,
      preferred: (item) => Number(item.key) === context.store.get().value,
      claims: (state, item) =>
        state.value ? Number(item.key) === state.value : item.key === "1",
      move(event, { from, items, rtl }) {
        if (event.ctrlKey || event.metaKey || event.altKey) {
          return;
        }
        if (event.key === "Home") {
          return items[0]?.key;
        }
        if (event.key === "End") {
          return items[items.length - 1]?.key;
        }
        const up =
          event.key === "ArrowUp" ||
          event.key === (rtl ? "ArrowLeft" : "ArrowRight");
        const down =
          event.key === "ArrowDown" ||
          event.key === (rtl ? "ArrowRight" : "ArrowLeft");
        if (!up && !down) {
          return;
        }
        const index = items.indexOf(from) + (up ? 1 : -1);
        return items[Math.max(0, Math.min(items.length - 1, index))]?.key;
      },
    });
    const preview = createPreview(context, {
      key: "preview",
      slot: "star",
      value: () => null,
      choose: (key, details) => rate(Number(key), details.event),
    });
    return {
      roving,
      preview,
      rate,
      keydown(event: KeyboardEvent, el: HTMLElement) {
        const moved = roving.keydown(event, el);
        if (moved) {
          change("value", Number(moved.key), {
            reason: "list-navigation",
            event,
          });
        }
      },
    };
  },
  slots: (slot) => ({
    root: slot({
      attrs: (state) => ({
        role: "radiogroup",
        "data-previewing": state.preview === null ? undefined : "",
      }),
    }),
    star: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, part) => {
        const index = Number(part.key);
        const shown =
          state.preview === null ? state.value : Number(state.preview);
        return {
          type: "button",
          role: "radio",
          "aria-checked": String(index === state.value),
          tabindex: part.api.roving.tabIndex(state, part),
          "data-filled": index <= shown ? "" : undefined,
          style: `--i: ${index}`,
        };
      },
      press: ({ api, key }, event) => {
        api.rate(Number(key), event);
      },
      on: {
        pointerenter: (event, { api, key }) => {
          if (event.pointerType === "mouse") {
            api.preview.show(key, { reason: "item-hover", event });
          }
        },
        pointerleave: (event, { api }) => {
          api.preview.clear({ reason: "item-hover", event });
        },
        keydown: (event, { el, api }) => {
          if (el) {
            api.keydown(event, el);
          }
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
  agent: { actions: ["rate"] },
});

const { Root: RatingRoot, Star: RatingStar } = createParts(rating, {
  root: "div",
  star: "button",
});

const VERDICTS = [
  "Not rated yet",
  "Poor",
  "Fair",
  "Good",
  "Great",
  "Wonderful",
];

function Rating() {
  const value = atom(4);
  return (
    <div class="lg-rate">
      <p class="lg-rate-place">Ryokan Kikuya, Kanazawa</p>
      <RatingRoot
        value={value()}
        onValueChange={(next) => value.set(next)}
        aria-label="Rate your stay"
        class="lg-rate-stars"
      >
        {[1, 2, 3, 4, 5].map((star) => (
          <RatingStar
            key={star}
            value={String(star)}
            aria-label={`${star} ${star === 1 ? "star" : "stars"}, ${VERDICTS[star]}`}
            class="lg-rate-star"
          >
            <StarIcon size={30} weight="fill" aria-hidden />
          </RatingStar>
        ))}
      </RatingRoot>
      <p class="lg-rate-word" aria-live="polite">
        {VERDICTS[value()]}
      </p>
    </div>
  );
}

/* 12. nearestInDirection: a map where focus stays put */

const PINS = [
  { name: "Anchorage", lon: -149.9, lat: 61.2, zone: "America/Anchorage" },
  { name: "Mexico City", lon: -99.1, lat: 19.4, zone: "America/Mexico_City" },
  { name: "Lima", lon: -77.0, lat: -12.0, zone: "America/Lima" },
  { name: "Dakar", lon: -17.4, lat: 14.7, zone: "Africa/Dakar" },
  { name: "Oslo", lon: 10.7, lat: 59.9, zone: "Europe/Oslo" },
  { name: "Nairobi", lon: 36.8, lat: -1.3, zone: "Africa/Nairobi" },
  { name: "Mumbai", lon: 72.9, lat: 19.1, zone: "Asia/Kolkata" },
  { name: "Seoul", lon: 127.0, lat: 37.6, zone: "Asia/Seoul" },
  { name: "Perth", lon: 115.9, lat: -32.0, zone: "Australia/Perth" },
].map((pin) => ({ ...pin, x: (pin.lon + 165) / 315, y: (70 - pin.lat) / 110 }));

const DIRECTIONS: Record<string, readonly [number, number]> = {
  ArrowRight: [1, 0],
  ArrowLeft: [-1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

function CityMap() {
  const current = atom("Dakar");
  const id = uid("map");
  const now = useMinute();
  const pin = PINS.find((item) => item.name === current()) ?? PINS[0];
  const clock = clockIn(pin.zone, now(), "en-GB");
  const rect = (item: (typeof PINS)[number]) => {
    const x = item.x * 1000;
    const y = item.y * 1000;
    return { left: x, right: x, top: y, bottom: y };
  };

  function onKeyDown(event: KeyboardEvent) {
    const direction = DIRECTIONS[event.key];
    if (!direction) {
      return;
    }
    event.preventDefault();
    const next = nearestInDirection(
      rect(pin),
      PINS.filter((item) => item !== pin).map((item) => ({
        key: item.name,
        rect: rect(item),
      })),
      direction
    );
    if (next) {
      current.set(next);
    }
  }

  return (
    <div class="lg-map">
      <div
        class="lg-map-board"
        role="listbox"
        tabindex={0}
        aria-label="World cities"
        aria-activedescendant={`${id}-${pin.name}`}
        onkeydown={onKeyDown}
      >
        {PINS.map((item) => (
          <div
            key={item.name}
            id={`${id}-${item.name}`}
            role="option"
            aria-selected={item === pin}
            class="lg-map-pin"
            data-side={item.x > 0.62 ? "start" : undefined}
            style={{ left: `${item.x * 100}%`, top: `${item.y * 100}%` }}
            onclick={() => current.set(item.name)}
          >
            <span class="lg-map-dot" />
            <span class="lg-map-name">{item.name}</span>
          </div>
        ))}
      </div>
      <div class="lg-map-foot" aria-live="polite">
        <p class="lg-map-city">
          {pin.name} <span>{clock.time}</span>
        </p>
        <p class="lg-hint">
          <Kbd>←</Kbd>
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd>
          <Kbd>→</Kbd>
        </p>
      </div>
    </div>
  );
}

/* 13. spatialMove: a QWERTZ keyboard */

const KEY_ROWS = ["QWERTZUIOP", "ASDFGHJKLÖ", "YXCVBNM"];

const keyboard = definePrimitive({
  name: "lg-keyboard",
  state: () => ({ focused: null as string | null, typed: "Grüß" }),
  api: (context) => {
    const roving = createRovingFocus(context, {
      slot: "key",
      key: "focused",
      move: spatialMove(),
    });
    return {
      roving,
      press(key: string) {
        const { typed } = context.store.get();
        if (key === "back") {
          context.store.set({ typed: typed.slice(0, -1) });
        } else {
          context.store.set({
            typed: (typed.length >= 12 ? "" : typed) + key.toLowerCase(),
          });
        }
      },
    };
  },
  slots: (slot) => ({
    root: slot<object, { typed: string }>({
      state: (state) => ({ typed: state.typed }),
    }),
    board: slot({ attrs: () => ({ role: "group" }) }),
    key: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, part) => ({
        type: "button",
        tabindex: part.api.roving.tabIndex(state, part),
      }),
      press: ({ api, key }) => api.press(key),
      on: {
        keydown: (event, { el, api }) => {
          if (el) {
            api.roving.keydown(event, el);
          }
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
});

const {
  Root: KeysRoot,
  Board: KeysBoard,
  Key,
} = createParts(keyboard, { root: "div", board: "div", key: "button" });

function Keyboard() {
  return (
    <KeysRoot class="lg-keys">
      {({ typed }) => (
        <>
          <p class="lg-keys-typed" aria-live="polite">
            {typed}
            <span class="lg-keys-caret" aria-hidden="true" />
          </p>
          <KeysBoard class="lg-keys-board" aria-label="QWERTZ keyboard">
            {KEY_ROWS.map((row, index) => (
              <div key={row} class="lg-keys-row" data-row={index}>
                {[...row].map((letter) => (
                  <Key key={letter} value={letter} class="lg-key">
                    {letter}
                  </Key>
                ))}
                {index === 2 && (
                  <Key
                    value="back"
                    class="lg-key"
                    data-wide=""
                    aria-label="Backspace"
                  >
                    <BackspaceIcon size={14} weight="fill" aria-hidden />
                  </Key>
                )}
              </div>
            ))}
          </KeysBoard>
          <p class="lg-hint">
            Focus <Kbd>B</Kbd> and press <Kbd>↑</Kbd>
          </p>
        </>
      )}
    </KeysRoot>
  );
}

/* 14. Focus recovery: delete a stop */

const stopList = definePrimitive({
  name: "lg-stops",
  options: { onRemove: "callback" },
  state: (options: { onRemove?: (key: string) => void }) => ({
    focused: null as string | null,
    removable: options.onRemove !== undefined,
  }),
  sync: (options) => ({ removable: options.onRemove !== undefined }),
  api: (context) => {
    const roving = createRovingFocus(context, { slot: "stop", key: "focused" });
    const recovery = createFocusRecovery<{ value: string; index: number }>({
      fallback: (lost) => {
        const items = roving.items();
        return (items[lost.props.index] ?? items.at(-1))?.el;
      },
    });
    return {
      roving,
      recovery,
      remove: (key: string) => context.options().onRemove?.(key),
      keydown(event: KeyboardEvent, el: HTMLElement, key: string) {
        if (event.key === "Delete" || event.key === "Backspace") {
          event.preventDefault();
          context.options().onRemove?.(key);
          return;
        }
        roving.keydown(event, el);
      },
    };
  },
  slots: (slot) => ({
    root: slot({ attrs: () => ({ role: "listbox" }) }),
    stop: slot<{ value: string; index: number }>({
      props: { value: "string", index: "number" },
      attrs: (state, part) => ({
        role: "option",
        "aria-selected": "false",
        "aria-keyshortcuts": state.removable ? "Delete" : undefined,
        tabindex: part.api.roving.tabIndex(state, part),
      }),
      on: {
        keydown: (event, { el, api, key }) => {
          if (el) {
            api.keydown(event, el, key);
          }
        },
      },
      bind: (el, part) => {
        const unbindFocus = part.api.roving.bind(el, part);
        const unbindRecovery = part.api.recovery.bind(el, part);
        return () => {
          unbindFocus();
          unbindRecovery();
        };
      },
    }),
  }),
});

const { Root: StopsRoot, Stop } = createParts(stopList, {
  root: "div",
  stop: "div",
});

const STOPS = [
  { name: "Bruges", day: "Mon" },
  { name: "Ghent", day: "Tue" },
  { name: "Antwerp", day: "Thu" },
  { name: "Delft", day: "Fri" },
  { name: "Utrecht", day: "Sun" },
];

function Stops() {
  const stops = atom(STOPS);
  const remove = (name: string) =>
    stops.update((list) => list.filter((stop) => stop.name !== name));
  return (
    <div class="lg-stops">
      <StopsRoot class="lg-stops-list" aria-label="Itinerary" onRemove={remove}>
        {stops().map((stop, index) => (
          <Stop
            key={stop.name}
            value={stop.name}
            index={index}
            class="lg-stops-item"
          >
            <span class="lg-stops-day">{stop.day}</span>
            <span class="lg-stops-name">{stop.name}</span>
            <span
              class="lg-stops-x"
              aria-hidden="true"
              onclick={() => remove(stop.name)}
            >
              <XIcon size={14} weight="bold" />
            </span>
          </Stop>
        ))}
      </StopsRoot>
      {stops().length ? (
        <p class="lg-hint">
          Focus a stop, press <Kbd>Delete</Kbd>
        </p>
      ) : (
        <button
          type="button"
          class="b-btn lg-stops-reset"
          onclick={() => stops.set(STOPS)}
        >
          <ArrowCounterClockwiseIcon size={14} weight="bold" aria-hidden />
          Restore the route
        </button>
      )}
      {!!stops().length && stops().length < STOPS.length && (
        <button
          type="button"
          class="lg-stops-undo"
          onclick={() => stops.set(STOPS)}
        >
          Restore
        </button>
      )}
    </div>
  );
}

/* 15. keepFocus: words move between lists */

const WORDS = [
  { word: "Obrigado", language: "Portuguese" },
  { word: "Kiitos", language: "Finnish" },
  { word: "Gracias", language: "Spanish" },
  { word: "Grazie", language: "Italian" },
  { word: "Takk", language: "Norwegian" },
];

function Words() {
  const known = atom<string[]>(["Gracias", "Grazie"]);
  const base = uid("words");
  const idOf = (word: string) => `${base}-${word}`;

  function move(word: string) {
    known.update((list) =>
      list.includes(word)
        ? list.filter((item) => item !== word)
        : [...list, word]
    );
    keepFocus(() => document.getElementById(idOf(word)) ?? undefined);
  }

  const column = (title: string, items: typeof WORDS) => (
    <section class="lg-words-col" aria-label={title}>
      <p class="lg-words-title">
        {title} <span>{items.length}</span>
      </p>
      <ul>
        {items.map(({ word, language }) => (
          <li key={word}>
            <button
              type="button"
              id={idOf(word)}
              class="lg-words-word"
              lang=""
              onclick={() => move(word)}
            >
              <span>{word}</span>
              <small>{language}</small>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div class="lg-words">
      <div class="lg-words-cols">
        {column(
          "Learning",
          WORDS.filter(({ word }) => !known().includes(word))
        )}
        {column(
          "Known",
          WORDS.filter(({ word }) => known().includes(word))
        )}
      </div>
      <p class="lg-hint">
        <Kbd>Enter</Kbd> moves a word, focus follows
      </p>
    </div>
  );
}

/* 16. Shortcuts per platform */

const SHORTCUTS = [
  { keys: "mod+d", label: "Fill down" },
  { keys: "mod+;", label: "Insert today" },
  { keys: "mod+shift+l", label: "Toggle filters" },
];

function capsOf(shortcut: string, apple: boolean) {
  // The label is wrapped in direction isolates so it reads left to right; keycaps don't need them.
  const label = formatShortcut(shortcut, apple).replace(
    /[\u200e\u200f\u2066-\u2069]/g,
    ""
  );
  return (apple ? [...label] : label.split("+")).filter(Boolean);
}

function Shortcuts() {
  const chosen = atom<boolean | null>(null);
  const detected = useShortcutHint("mod+k")
    .ariaKeyshortcuts()
    .startsWith("Meta");
  const apple = chosen() ?? detected;
  const hit = atom<{ label: string; at: number } | null>(null);
  const timer = atom<ReturnType<typeof setTimeout> | undefined>(undefined, {
    snapshot: false,
  });
  watch.once(() => () => clearTimeout(timer()));

  function flash(label: string) {
    hit.set({ label, at: Date.now() });
    clearTimeout(timer());
    timer.set(setTimeout(() => hit.set(null), 900));
  }

  function onKeyDown(event: KeyboardEvent) {
    const match = SHORTCUTS.find((item) =>
      matchesShortcut(event, item.keys, apple)
    );
    if (!match) {
      return;
    }
    event.preventDefault();
    flash(match.label);
  }

  return (
    <div class="lg-sc" onkeydown={onKeyDown}>
      <div class="lg-sc-platforms" role="group" aria-label="Platform">
        <button
          type="button"
          class="lg-sc-platform"
          aria-pressed={apple}
          onclick={() => chosen.set(true)}
        >
          Mac
        </button>
        <button
          type="button"
          class="lg-sc-platform"
          aria-pressed={!apple}
          onclick={() => chosen.set(false)}
        >
          Windows
        </button>
      </div>
      <ul class="lg-sc-list">
        {SHORTCUTS.map((item) => (
          <li key={item.keys}>
            <button
              type="button"
              class="lg-sc-row"
              aria-keyshortcuts={ariaKeyshortcuts(item.keys, apple)}
              data-hit={hit()?.label === item.label ? "" : undefined}
              onclick={() => flash(item.label)}
            >
              <span>{item.label}</span>
              <span class="lg-sc-caps" aria-hidden="true">
                {capsOf(item.keys, apple).map((cap, index) => (
                  <Kbd key={index}>{cap}</Kbd>
                ))}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p class="lg-hint" aria-live="polite">
        {hit() ? `${hit()!.label} matched` : "Focus a row, then press its keys"}
      </p>
    </div>
  );
}

/* 17. announce, with lines that animate in and out */

const RATE = 10.38;
const AMOUNTS = [50, 100, 250];

function LogLine({ text }: { text: string }) {
  let item: HTMLLIElement | null = null;
  watch.once(() => (item ? animateIn(item) : undefined));
  return (
    <li
      ref={(el) => {
        item = el as HTMLLIElement | null;
      }}
      class="lg-say-line"
    >
      {text}
    </li>
  );
}

function Announce() {
  const fromPounds = atom(true);
  const amount = atom(100);
  const log = atom<{ id: number; text: string }[]>([]);
  let logEl: HTMLUListElement | null = null;
  const nextId = atom(0, { snapshot: false });

  const from = fromPounds() ? "GBP" : "HKD";
  const to = fromPounds() ? "HKD" : "GBP";
  const money = (value: number, currency: string) =>
    formatNumber(value, "en-GB", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    });
  const converted = (value: number, pounds: boolean) =>
    pounds ? value * RATE : value / RATE;

  function say(value: number, pounds: boolean) {
    const text = `${money(value, pounds ? "GBP" : "HKD")} is about ${money(converted(value, pounds), pounds ? "HKD" : "GBP")}`;
    announce(text);
    nextId.update((id) => id + 1);
    log.update((lines) => [...lines, { id: nextId(), text }].slice(-2));
  }

  function clear() {
    const lines = [...(logEl?.children ?? [])] as HTMLElement[];
    let left = lines.length;
    if (!left) {
      return;
    }
    for (const line of lines) {
      animateOut(line, () => {
        left -= 1;
        if (!left) {
          log.set([]);
        }
      });
    }
  }

  return (
    <div class="lg-say">
      <p class="lg-say-value">
        {money(converted(amount(), fromPounds()), to)}
        <span>from {money(amount(), from)}</span>
      </p>
      <div class="lg-say-controls">
        {AMOUNTS.map((value) => (
          <button
            key={value}
            type="button"
            class="lg-say-amount"
            aria-pressed={value === amount()}
            onclick={() => {
              amount.set(value);
              say(value, fromPounds());
            }}
          >
            {money(value, from)}
          </button>
        ))}
        <button
          type="button"
          class="lg-say-swap"
          aria-label={`Convert from ${to} instead`}
          onclick={() => {
            fromPounds.update((pounds) => !pounds);
            say(amount(), !fromPounds());
          }}
        >
          <ArrowsLeftRightIcon size={14} weight="bold" aria-hidden />
        </button>
      </div>
      <div class="lg-say-log">
        <p class="lg-say-head">
          <span>Screen reader hears</span>
          {!!log().length && (
            <button type="button" class="lg-say-clear" onclick={clear}>
              Clear
            </button>
          )}
        </p>
        <ul
          ref={(el) => {
            logEl = el as HTMLUListElement | null;
          }}
        >
          {log().map((line) => (
            <LogLine key={line.id} text={line.text} />
          ))}
          {!log().length && (
            <li class="lg-say-empty">Press an amount to hear it</li>
          )}
        </ul>
      </div>
    </div>
  );
}

/* 18. Direction and page language: a phrasebook */

const PHRASES = [
  {
    tag: "ar_EG",
    name: "العربية",
    text: "أين المحطة؟",
    dir: "rtl",
    currency: "EGP",
    fare: 30,
  },
  {
    tag: "pt_BR",
    name: "Português",
    text: "Onde fica a estação?",
    dir: "ltr",
    currency: "BRL",
    fare: 5.2,
  },
  {
    tag: "he_IL",
    name: "עברית",
    text: "איפה התחנה?",
    dir: "rtl",
    currency: "ILS",
    fare: 8.5,
  },
  {
    tag: "ja_JP",
    name: "日本語",
    text: "駅はどこですか？",
    dir: "ltr",
    currency: "JPY",
    fare: 210,
  },
  {
    tag: "en_GB",
    name: "English",
    text: "Where is the station?",
    dir: "ltr",
    currency: "GBP",
    fare: 2.8,
  },
];

function Phrasebook() {
  const index = atom(0);
  let fare: HTMLSpanElement | null = null;
  const phrase = PHRASES[index()];
  const locale = toLocale(phrase.tag);
  const go = (by: number) =>
    index.update((current) => (current + by + PHRASES.length) % PHRASES.length);

  // pageLocale reads the nearest lang attribute, so the fare follows the card's language.
  const paintFare = () => {
    if (!fare) {
      return;
    }
    fare.textContent = formatNumber(PHRASES[index()].fare, pageLocale(fare), {
      style: "currency",
      currency: PHRASES[index()].currency,
    });
  };
  watch.once(() => {
    paintFare();
    return undefined;
  });
  watch(index, () => {
    paintFare();
    return undefined;
  });

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
      return;
    }
    event.preventDefault();
    const forward = isRTL(event.currentTarget as HTMLElement)
      ? "ArrowLeft"
      : "ArrowRight";
    go(event.key === forward ? 1 : -1);
  }

  return (
    <div class="lg-phrase">
      <div
        class="lg-phrase-card"
        lang={locale}
        dir={phrase.dir}
        tabindex={0}
        role="group"
        aria-roledescription="phrase"
        aria-label={`Phrase ${index() + 1} of ${PHRASES.length}`}
        onkeydown={onKeyDown}
      >
        <p class="lg-phrase-lang">{phrase.name}</p>
        <p class="lg-phrase-text">{phrase.text}</p>
        <p class="lg-phrase-fare">
          <span
            ref={(el) => {
              fare = el as HTMLSpanElement | null;
            }}
          />
        </p>
      </div>
      <div class="lg-phrase-nav">
        <button
          type="button"
          class="lg-phrase-btn"
          aria-label="Previous phrase"
          onclick={() => go(-1)}
        >
          <CaretLeftIcon size={14} weight="bold" aria-hidden />
        </button>
        <p class="lg-phrase-tag">
          <code>{phrase.tag}</code> <span aria-hidden="true">→</span>{" "}
          <code>{locale}</code>
          <span class="lg-phrase-dir">
            {phrase.dir === "rtl" ? "RTL" : "LTR"}
          </span>
        </p>
        <button
          type="button"
          class="lg-phrase-btn"
          aria-label="Next phrase"
          onclick={() => go(1)}
        >
          <CaretRightIcon size={14} weight="bold" aria-hidden />
        </button>
      </div>
    </div>
  );
}

/* 19. A light, dark or system scope, remembered on this device */

type SchemeReason = "item-press" | "list-navigation";
type Scheme = "light" | "dark" | "system";

const schemePicker = definePrimitive({
  name: "lg-scheme",
  options: {
    value: "string",
    defaultValue: "string",
    onValueChange: "callback",
  },
  controlled: ["value"],
  state: (options: {
    value?: string;
    defaultValue?: string;
    onValueChange?: (
      value: string,
      details: ChangeDetails<SchemeReason>
    ) => void;
  }) => ({
    value: options.value ?? options.defaultValue ?? "system",
    focused: null as string | null,
  }),
  sync: (options) =>
    options.value === undefined ? {} : { value: options.value },
  api: (context) => {
    const change = createChange(context);
    const roving = createRovingFocus(context, {
      slot: "option",
      key: "focused",
      orientation: () => "horizontal",
      loop: () => true,
      remember: false,
      preferred: (item) => item.key === context.store.get().value,
      claims: (state, item) => item.key === state.value,
    });
    return {
      roving,
      pick: (value: string, event?: Event) =>
        change("value", value, { reason: "item-press", event }),
      keydown(event: KeyboardEvent, el: HTMLElement) {
        const moved = roving.keydown(event, el);
        if (moved) {
          change("value", moved.key, { reason: "list-navigation", event });
        }
      },
    };
  },
  slots: (slot) => ({
    root: slot({ attrs: () => ({ role: "radiogroup" }) }),
    option: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, part) => ({
        type: "button",
        role: "radio",
        "aria-checked": String(state.value === part.key),
        "data-checked": state.value === part.key ? "" : undefined,
        tabindex: part.api.roving.tabIndex(state, part),
      }),
      press: ({ api, key }, event) => {
        api.pick(key, event);
      },
      on: {
        keydown: (event, { el, api }) => {
          if (el) {
            api.keydown(event, el);
          }
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
});

const { Root: SchemeRoot, Option: SchemeOption } = createParts(schemePicker, {
  root: "div",
  option: "button",
});

const SCHEME_KEY = "lg-scheme";
const SCHEMES = [
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "system", label: "Auto", icon: DesktopIcon },
] as const;

function readScheme(): Scheme {
  try {
    const saved = localStorage.getItem(SCHEME_KEY);
    return saved === "light" || saved === "dark" || saved === "system"
      ? saved
      : "dark";
  } catch {
    return "dark";
  }
}

function SchemeScope() {
  const scheme = atom<Scheme>(readScheme());
  const systemDark = useMedia("(prefers-color-scheme: dark)");
  const resolved =
    scheme() === "system" ? (systemDark() ? "dark" : "light") : scheme();

  function choose(next: string) {
    scheme.set(next as Scheme);
    try {
      localStorage.setItem(SCHEME_KEY, next);
    } catch {
      // Storage can be unavailable, like in a private window. The choice still applies.
    }
  }

  return (
    <div class="lg-scheme" data-scheme={resolved}>
      <div class="lg-scheme-ticket">
        <p class="lg-scheme-train">Nightjet 466</p>
        <p class="lg-scheme-route">Wien Hbf → Venezia</p>
        <p class="lg-scheme-meta">Couchette 4 · 21:27</p>
      </div>
      <SchemeRoot
        value={scheme()}
        onValueChange={choose}
        aria-label="Color scheme"
        class="lg-scheme-picker"
      >
        {SCHEMES.map(({ value, label, icon: Icon }) => (
          <SchemeOption key={value} value={value} class="lg-scheme-option">
            <Icon size={14} weight="fill" aria-hidden />
            {label}
          </SchemeOption>
        ))}
      </SchemeRoot>
    </div>
  );
}

export const tiles: Tile[] = [
  {
    id: "language-city-search",
    title: "Find any city.",
    blurb: "Ranked as you type, matches marked, accents ignored.",
    size: "large",
    Demo: CitySearch,
  },
  {
    id: "language-typeahead",
    title: "Type to jump.",
    blurb: "Letters find the currency.",
    tone: "paper",
    Demo: Typeahead,
  },
  {
    id: "language-number-format",
    title: "Pick a format.",
    blurb: "Arrows move, Tab leaves the group.",
    Demo: NumberFormats,
  },
  {
    id: "language-seats",
    title: "Choose a seat.",
    blurb: "A keyboard grid that skips taken seats.",
    size: "tall",
    tone: "blueprint",
    Demo: Seats,
  },
  {
    id: "language-sheet",
    title: "Copy a block.",
    blurb: "Shift-select cells, paste back as rows.",
    size: "wide",
    Demo: Sheet,
  },
  {
    id: "language-stay",
    title: "Book the stay.",
    blurb: "A two-month range with a live night count.",
    size: "wide",
    tone: "sky",
    Demo: Stay,
  },
  {
    id: "language-departure",
    title: "Type or pick.",
    blurb: "Swiss date order, calendar on demand.",
    Demo: Departure,
  },
  {
    id: "language-parse-date",
    title: "Same digits, new date.",
    blurb: "Each locale reads its own order.",
    tone: "paper",
    Demo: ParseDate,
  },
  {
    id: "language-weeks",
    title: "Weeks start elsewhere.",
    blurb: "One month, three local grids.",
    tone: "sage",
    Demo: Weeks,
  },
  {
    id: "language-nights",
    title: "Count the days.",
    blurb: "A stepper primitive doing date math.",
    tone: "signal",
    Demo: Nights,
  },
  {
    id: "language-rating",
    title: "Rate the ryokan.",
    blurb: "Stars built from scratch.",
    tone: "butter",
    Demo: Rating,
  },
  {
    id: "language-map",
    title: "Arrows follow the map.",
    blurb: "The nearest city that way wins.",
    tone: "paper",
    Demo: CityMap,
  },
  {
    id: "language-keyboard",
    title: "Keys by position.",
    blurb: "Up from B lands where it looks.",
    tone: "ink",
    Demo: Keyboard,
  },
  {
    id: "language-stops",
    title: "Delete, stay put.",
    blurb: "Focus lands on the next stop.",
    Demo: Stops,
  },
  {
    id: "language-words",
    title: "Focus follows.",
    blurb: "Move a word, keep your place.",
    tone: "paper",
    Demo: Words,
  },
  {
    id: "language-shortcuts",
    title: "Shortcuts per platform.",
    blurb: "⌘ on a Mac, Ctrl elsewhere.",
    Demo: Shortcuts,
  },
  {
    id: "language-announce",
    title: "Heard, not seen.",
    blurb: "What a screen reader is told.",
    tone: "ink",
    Demo: Announce,
  },
  {
    id: "language-phrasebook",
    title: "Read right to left.",
    blurb: "Arrows follow each language's direction.",
    tone: "paper",
    Demo: Phrasebook,
  },
  {
    id: "language-scheme",
    title: "Light, dark or auto.",
    blurb: "One tile's scheme, remembered here.",
    Demo: SchemeScope,
  },
];
