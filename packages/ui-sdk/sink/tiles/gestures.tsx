import {
  bindDrag,
  bindHold,
  bindRepeat,
  bindScrollPicker,
  createPointerKind,
  isFocusFromKeyboard,
  sourceOf,
} from "@ui-sdk/core";
import { sheetPhysics } from "@ui-sdk/core/drawer";
import {
  createVelocityTracker,
  projectDistance,
  rubberBand,
  solveSpring,
} from "@ui-sdk/core/gesture";
import { clamp } from "@ui-sdk/core/number";
import { atom, untrack, watch } from "ilha";
import type { JSX } from "ilha/jsx-runtime";

import { Listbox, ListboxItem } from "../../src/listbox.tsx";
import { usePreference } from "../../src/preferences.tsx";
// Ported from vercel-labs/ui apps/docs/app/sink/tiles/gestures.tsx (Apache-2.0). React -> Ilha; behavior and styling unchanged.
import {
  AlarmIcon,
  ArrowCounterClockwiseIcon,
  CoffeeIcon,
  MinusIcon,
  PlusIcon,
  StarIcon,
  TrashIcon,
  UsersIcon,
} from "../icons";
import type { Tile } from "../types";

let nextId = 0;
const uid = (p: string) => p + "-" + ++nextId;

const reduced = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* 1. Hold to delete: bindHold */

const HOLD_DELAY = 1200;

function HoldToDelete() {
  let buttonEl: HTMLButtonElement | null = null;
  let undoEl: HTMLButtonElement | null = null;
  const stopHold = atom(
    { fn: undefined as (() => void) | undefined },
    { snapshot: false }
  );
  const refocus = atom(false, { snapshot: false });
  const hint = uid("hold");
  const deleted = atom(false);
  const early = atom(false);

  watch.once(() => () => {
    untrack(() => stopHold().fn)?.();
  });

  const restore = () => {
    refocus.set(document.activeElement === undoEl);
    early.set(false);
    deleted.set(false);
  };

  return (
    <div class="gs-hold" data-deleted={deleted() ? "" : undefined}>
      <div class="gs-hold-project">
        <span class="gs-hold-icon" aria-hidden>
          <TrashIcon size={16} weight="bold" />
        </span>
        <span class="gs-hold-name">acme-storefront</span>
        <span class="gs-hold-meta">Production · 128 deploys</span>
      </div>
      {deleted() ? (
        <div class="gs-hold-done" role="status">
          <span>Project deleted.</span>
          <button
            ref={(el) => {
              undoEl = el;
              if (el && untrack(() => refocus())) {
                refocus.set(false);
                el.focus();
              }
            }}
            type="button"
            class="b-btn"
            data-variant="ghost"
            onclick={restore}
          >
            <ArrowCounterClockwiseIcon size={14} weight="bold" aria-hidden />
            Undo
          </button>
        </div>
      ) : (
        <>
          <button
            ref={(el) => {
              buttonEl = el;
              if (!el) {
                untrack(() => stopHold().fn)?.();
                stopHold.set({ fn: undefined });
                return;
              }
              if (untrack(() => refocus())) {
                refocus.set(false);
                el.focus();
              }
              untrack(() => stopHold().fn)?.();
              stopHold.set({
                fn: bindHold(el, {
                  delay: HOLD_DELAY,
                  onPress: () => early.set(false),
                  onHold: () => {
                    refocus.set(document.activeElement === buttonEl);
                    deleted.set(true);
                  },
                  onEnd: ({ held, canceled }) => early.set(!held && !canceled),
                }),
              });
            }}
            type="button"
            class="gs-hold-button"
            aria-describedby={hint}
          >
            <span class="gs-hold-fill" aria-hidden />
            <span class="gs-hold-label">Delete project</span>
          </button>
          <span
            id={hint}
            class="gs-hold-hint"
            data-early={early() || undefined}
          >
            {early()
              ? "Keep holding to delete."
              : "Press and hold. Esc cancels."}
          </span>
        </>
      )}
    </div>
  );
}

/* 2. Guest stepper: bindRepeat */

const CAPACITY = 120;

function isPaced(count: number) {
  const tick = count - 1;
  const every = tick <= 12 ? 4 : tick <= 36 ? 2 : 1;
  return tick % every === 0;
}

function StepButton({
  label,
  atBound,
  onStep,
  children,
}: {
  label: string;
  atBound: boolean;
  onStep: () => boolean;
  children: JSX.Element;
}) {
  const bound = atom(atBound, { snapshot: false });
  if (untrack(() => bound()) !== atBound) {
    bound.set(atBound);
  }
  const buttonAt = atom<HTMLButtonElement | null>(null, { snapshot: false });
  const stopRepeat = atom(
    { fn: undefined as (() => void) | undefined },
    { snapshot: false }
  );

  watch.once(() => () => {
    untrack(() => stopRepeat().fn)?.();
  });

  return (
    <button
      ref={(el) => {
        if (!el || untrack(() => buttonAt()) === el) {
          return;
        }
        untrack(() => stopRepeat().fn)?.();
        buttonAt.set(el);
        stopRepeat.set({
          fn: bindRepeat(el, {
            repeat: 40,
            disabled: () => bound(),
            onStep: ({ count }) => !isPaced(count) || onStep(),
          }),
        });
      }}
      type="button"
      class="gs-step"
      aria-label={label}
      aria-disabled={atBound || undefined}
    >
      {children}
    </button>
  );
}

function GuestStepper() {
  const guests = atom(24);
  const current = atom(guests(), { snapshot: false });

  const add = (amount: number) => {
    const next = clamp(current() + amount, 0, CAPACITY);
    current.set(next);
    guests.set(next);
    return next > 0 && next < CAPACITY;
  };

  return (
    <div class="gs-guests">
      <div class="gs-guests-event">
        <span class="gs-guests-name">Rooftop launch</span>
        <span class="gs-guests-when">Fri · 7 PM</span>
      </div>
      <div class="gs-guests-row">
        <StepButton
          label="Remove guest"
          atBound={guests() === 0}
          onStep={() => add(-1)}
        >
          <MinusIcon size={18} weight="bold" aria-hidden />
        </StepButton>
        <output class="gs-guests-count" aria-live="polite">
          <span class="gs-guests-number">{guests()}</span>
          <span class="gs-guests-unit">
            <UsersIcon size={12} weight="bold" aria-hidden />
            guests
          </span>
        </output>
        <StepButton
          label="Add guest"
          atBound={guests() === CAPACITY}
          onStep={() => add(1)}
        >
          <PlusIcon size={18} weight="bold" aria-hidden />
        </StepButton>
      </div>
      <div class="gs-guests-capacity" aria-hidden>
        <span class="gs-guests-bar" style={{ "--fill": guests() / CAPACITY }} />
      </div>
      <span class="gs-guests-left">
        {guests() === CAPACITY
          ? "Venue full"
          : `${CAPACITY - guests()} spots left`}
      </span>
    </div>
  );
}

/* 3. Alarm wheels: bindScrollPicker */

const HOURS = Array.from({ length: 12 }, (_, index) => String(index + 1));
const MINUTES = Array.from({ length: 12 }, (_, index) =>
  String(index * 5).padStart(2, "0")
);
const PERIODS = ["AM", "PM"];

function Wheel({
  label,
  options,
  value,
  onValueChange,
}: {
  label: string;
  options: string[];
  value: string;
  onValueChange: (value: string) => void;
}) {
  const listAt = atom<HTMLDivElement | null>(null, { snapshot: false });
  const stopPicker = atom(
    { fn: undefined as (() => void) | undefined },
    { snapshot: false }
  );
  const select = (index: number) => onValueChange(options[index]);

  watch.once(() => () => {
    untrack(() => stopPicker().fn)?.();
  });

  return (
    <Listbox
      ref={(el) => {
        const node = el as HTMLDivElement | null;
        if (!node || untrack(() => listAt()) === node) {
          return;
        }
        untrack(() => stopPicker().fn)?.();
        listAt.set(node);
        stopPicker.set({
          fn: bindScrollPicker(node, { onSelect: (index) => select(index) }),
        });
      }}
      class="gs-wheel"
      aria-label={label}
      keepInView={false}
      value={value}
      onValueChange={(next) => next && onValueChange(next)}
    >
      {options.map((option) => (
        <ListboxItem key={option} value={option} class="gs-wheel-item">
          {option}
        </ListboxItem>
      ))}
    </Listbox>
  );
}

function AlarmWheels() {
  const hour = atom("7");
  const minute = atom("30");
  const period = atom("AM");
  return (
    <div class="gs-alarm">
      <div class="gs-alarm-head">
        <AlarmIcon size={14} weight="bold" aria-hidden />
        <span>
          Wake up at{" "}
          <strong>
            {hour()}:{minute()} {period()}
          </strong>
        </span>
      </div>
      <div class="gs-wheels" dir="ltr">
        <Wheel
          label="Hour"
          options={HOURS}
          value={hour()}
          onValueChange={(value) => hour.set(value)}
        />
        <span class="gs-wheels-colon" aria-hidden>
          :
        </span>
        <Wheel
          label="Minute"
          options={MINUTES}
          value={minute()}
          onValueChange={(value) => minute.set(value)}
        />
        <Wheel
          label="AM or PM"
          options={PERIODS}
          value={period()}
          onValueChange={(value) => period.set(value)}
        />
      </div>
    </div>
  );
}

/* 4. Bottom sheet: sheetPhysics */

const SNAPS = ["Peek", "Half", "Full"];
const CAFES = [
  { name: "Café Lumen", rating: "4.8", far: "2 min" },
  { name: "Fábrica Coffee", rating: "4.7", far: "5 min" },
  { name: "Copenhagen Coffee Lab", rating: "4.6", far: "7 min" },
  { name: "Hello, Kristof", rating: "4.6", far: "9 min" },
  { name: "Dear Breakfast", rating: "4.5", far: "11 min" },
  { name: "Comoba", rating: "4.5", far: "12 min" },
  { name: "Café Janis", rating: "4.4", far: "14 min" },
  { name: "Heim Café", rating: "4.4", far: "15 min" },
];
const FILTERS = ["Open now", "Wi-Fi", "Outdoor seats", "Oat milk"];
const physics = sheetPhysics.ios;

function stopsFor(height: number) {
  return [64, Math.round(height * 0.5), height - 10];
}

function nearestStop(stops: number[], at: number) {
  let best = 0;
  for (let index = 1; index < stops.length; index++) {
    if (Math.abs(stops[index] - at) < Math.abs(stops[best] - at)) {
      best = index;
    }
  }
  return best;
}

function releaseStop(stops: number[], shown: number, velocity: number) {
  if (Math.abs(velocity) < physics.minFlingVelocity) {
    return nearestStop(stops, shown);
  }
  const landing = nearestStop(
    stops,
    shown + projectDistance(velocity, physics.projectionRate)
  );
  const ahead =
    velocity > 0
      ? stops.findIndex((stop) => stop > shown + 1)
      : stops.findLastIndex((stop) => stop < shown - 1);
  if (ahead === -1) {
    return landing;
  }
  return velocity > 0 ? Math.max(landing, ahead) : Math.min(landing, ahead);
}

function MapSheet() {
  const refs = atom.lazy(
    () => ({
      frameEl: null as HTMLDivElement | null,
      sheetEl: null as HTMLDivElement | null,
      shown: 0,
      stops: [0, 0, 0] as number[],
      snapRef: 0,
      cancel: () => {},
      stop: undefined as (() => void) | undefined,
      observedEl: null as HTMLDivElement | null,
      disconnectObserver: undefined as (() => void) | undefined,
    }),
    { snapshot: false }
  );
  const heightId = uid("sheet");
  const snap = atom(0);

  watch.once(() => () => {
    const r = refs();
    r.disconnectObserver?.();
    r.cancel();
    r.stop?.();
  });

  const paint = (height: number) => {
    const r = refs();
    r.shown = height;
    const el = r.sheetEl;
    if (!el) {
      return;
    }
    const [low, , high] = r.stops;
    el.style.translate = `0 ${high - height}px`;
    r.frameEl?.style.setProperty(
      "--sheet-progress",
      String(clamp((height - low) / (high - low), 0, 1))
    );
  };

  const settle = (index: number, velocity = 0) => {
    const r = refs();
    r.cancel();
    r.snapRef = index;
    snap.set(index);
    const to = r.stops[index];
    if (reduced()) {
      paint(to);
      return;
    }
    const damping =
      Math.abs(velocity) >= physics.minFlingVelocity
        ? physics.momentumDampingRatio
        : physics.dampingRatio;
    const spring = solveSpring(
      physics.response,
      damping,
      r.shown - to,
      velocity
    );
    const start = performance.now();
    let frameId = 0;
    const tick = (now: number) => {
      const offset = spring.position(now - start);
      if (
        Math.abs(offset) < 0.5 &&
        Math.abs(spring.velocity(now - start)) < 0.01
      ) {
        paint(to);
        return;
      }
      paint(to + offset);
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    r.cancel = () => cancelAnimationFrame(frameId);
  };

  const down = (event: PointerEvent) => {
    if (event.button !== 0) {
      return;
    }
    const r = refs();
    r.cancel();
    const el = event.currentTarget as HTMLDivElement;
    const startY = event.clientY;
    const from = r.shown;
    const tracker = createVelocityTracker();
    tracker.add(event.timeStamp, from);
    const [low, , high] = r.stops;
    const stretch = physics.rubberBandDimension ?? high;
    const band = (raw: number) =>
      raw > high
        ? high + rubberBand(raw - high, stretch, physics.rubberBand)
        : raw < low
          ? low - rubberBand(low - raw, stretch, physics.rubberBand)
          : raw;
    r.stop?.();
    r.stop = bindDrag(el, event, {
      threshold:
        event.pointerType === "mouse" ? physics.mouseSlop : physics.touchSlop,
      cancelOnEscape: true,
      onStart: () => el.setAttribute("data-dragging", ""),
      onMove: ({ y, event: move }) => {
        const raw = from + startY - y;
        tracker.add(move.timeStamp, raw);
        paint(band(raw));
      },
      onEnd: (up, canceled) => {
        el.removeAttribute("data-dragging");
        if (canceled) {
          settle(r.snapRef);
          return;
        }
        const velocity = tracker.velocity(up.timeStamp);
        settle(releaseStop(r.stops, r.shown, velocity), velocity);
      },
    });
  };

  const key = (event: KeyboardEvent) => {
    const last = SNAPS.length - 1;
    const next = {
      ArrowUp: Math.min(snap() + 1, last),
      ArrowDown: Math.max(snap() - 1, 0),
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    settle(next);
  };

  return (
    <div
      ref={(el) => {
        const r = refs();
        r.frameEl = el;
        if (!el || r.observedEl === el) {
          return;
        }
        r.disconnectObserver?.();
        const observer = new ResizeObserver(() => {
          r.stops = stopsFor(el.clientHeight);
          const sheet = r.sheetEl;
          if (sheet) {
            sheet.style.height = `calc(${r.stops[2]}px + var(--gs-sheet-bleed))`;
          }
          r.cancel();
          paint(r.stops[r.snapRef]);
        });
        observer.observe(el);
        r.observedEl = el;
        r.disconnectObserver = () => observer.disconnect();
      }}
      class="gs-map"
      data-morph-preserve="style"
    >
      <div class="gs-map-ground" aria-hidden>
        <span class="gs-map-road" data-road="a" />
        <span class="gs-map-road" data-road="b" />
        <span class="gs-map-road" data-road="c" />
        <span class="gs-map-park" />
        {[0, 1, 2, 3, 4].map((index) => (
          <span key={index} class="gs-map-pin" data-pin={index}>
            <CoffeeIcon size={11} weight="fill" />
          </span>
        ))}
      </div>
      <span class="gs-map-scrim" aria-hidden />
      <div
        ref={(el) => {
          refs().sheetEl = el;
        }}
        class="gs-sheet"
        data-morph-preserve="style data-dragging"
        onpointerdown={down}
      >
        <button
          type="button"
          class="gs-sheet-handle"
          aria-label="Resize results"
          aria-describedby={heightId}
          onclick={() => settle((snap() + 1) % SNAPS.length)}
          onkeydown={key}
        />
        <span id={heightId} class="sr-only" aria-live="polite">
          {SNAPS[snap()]} height
        </span>
        <div class="gs-sheet-head">
          <span class="gs-sheet-title">Coffee nearby</span>
          <span class="gs-sheet-sub">8 open now · walking</span>
        </div>
        <div class="gs-sheet-filters">
          {FILTERS.map((filter) => (
            <span key={filter}>{filter}</span>
          ))}
        </div>
        <ul class="gs-sheet-list">
          {CAFES.map((cafe) => (
            <li key={cafe.name}>
              <span class="gs-sheet-cup" aria-hidden>
                <CoffeeIcon size={14} weight="fill" />
              </span>
              <span class="gs-sheet-name">{cafe.name}</span>
              <span class="gs-sheet-rating">
                <StarIcon size={10} weight="fill" aria-hidden />
                {cafe.rating}
              </span>
              <span class="gs-sheet-far">{cafe.far}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* 5. Mention previews: createPointerKind, isFocusFromKeyboard */

const PEOPLE: Record<string, { name: string; role: string; time: string }> = {
  maya: { name: "Maya Chen", role: "Design lead", time: "4:12 PM in Lisbon" },
  jonas: {
    name: "Jonas Weber",
    role: "Infrastructure",
    time: "5:12 PM in Berlin",
  },
  priya: { name: "Priya Raman", role: "Product", time: "8:42 PM in Pune" },
};

const SOURCES: Record<string, string> = {
  mouse: "Opened by hover",
  touch: "Opened by tap",
  pen: "Opened by pen",
  keyboard: "Opened from the keyboard",
  virtual: "Opened by a virtual click",
};

const pointerKind = createPointerKind();

function MentionPreviews() {
  const kind = usePreference(pointerKind);
  let threadEl: HTMLDivElement | null = null;
  const timer = atom(0, { snapshot: false });
  const cardId = uid("mention");
  const open = atom<string | null>(null);
  const pinned = atom(false);
  const person = atom("maya");
  const place = atom({ x: 0, y: 0, fresh: true });
  const source = atom<string | null>(null);
  const hovers = kind().hover === "hover";

  watch.once(() => () => {
    clearTimeout(untrack(() => timer()));
  });

  const show = (target: HTMLElement, id: string, how: string, pin = false) => {
    clearTimeout(timer());
    const box = threadEl!;
    const width = Math.min(232, box.clientWidth);
    place.set({
      x: clamp(target.offsetLeft, 0, box.clientWidth - width),
      y: target.offsetTop + target.offsetHeight + 6,
      fresh: open() === null,
    });
    person.set(id);
    open.set(id);
    pinned.set(pin);
    source.set(how);
  };
  const close = () => {
    clearTimeout(timer());
    open.set(null);
    pinned.set(false);
  };
  const closeSoon = () => {
    clearTimeout(timer());
    if (!pinned()) {
      timer.set(window.setTimeout(close, 220));
    }
  };

  const mention = (id: string) => ({
    type: "button" as const,
    class: "gs-mention",
    "aria-expanded": open() === id,
    "aria-controls": cardId,
    onpointerenter: (event: PointerEvent) => {
      if (!hovers || event.pointerType !== "mouse" || pinned()) {
        return;
      }
      const target = event.currentTarget as HTMLElement;
      clearTimeout(timer());
      timer.set(
        window.setTimeout(() => show(target, id, "mouse"), open() ? 0 : 320)
      );
    },
    onpointerleave: () => closeSoon(),
    onfocus: (event: FocusEvent) => {
      if (isFocusFromKeyboard()) {
        show(event.currentTarget as HTMLElement, id, "keyboard");
      }
    },
    onblur: (event: FocusEvent) => {
      const next = event.relatedTarget;
      if (!(next instanceof HTMLElement && next.matches(".gs-mention"))) {
        close();
      }
    },
    onclick: (event: MouseEvent) => {
      if (open() === id && pinned()) {
        close();
        return;
      }
      show(event.currentTarget as HTMLElement, id, sourceOf(event), true);
    },
  });

  const hover = kind().hover;
  const hint =
    hover === "hover"
      ? "Hover a name to preview it. Click to pin."
      : hover === "none"
        ? "Tap a name to open it."
        : "Point at a name, tap it, or Tab to it.";
  const shownPerson = PEOPLE[person()];
  const shownSource = source();

  return (
    <div
      ref={(el) => {
        threadEl = el;
      }}
      class="gs-thread"
      onkeydown={(event: KeyboardEvent) =>
        event.key === "Escape" && open() && close()
      }
    >
      <p class="gs-thread-hint">
        <span>{hint}</span>
        {shownSource && (
          <span class="gs-thread-source">{SOURCES[shownSource]}</span>
        )}
      </p>
      <div class="gs-message">
        <span class="gs-message-avatar" aria-hidden>
          AL
        </span>
        <div class="gs-message-body">
          <span class="gs-message-meta">
            <strong>Alex Lindqvist</strong> 10:24
          </span>
          <p class="gs-message-text">
            <button {...mention("maya")}>@Maya</button> can you check the new
            onboarding with <button {...mention("jonas")}>@Jonas</button> before
            Friday? <button {...mention("priya")}>@Priya</button> has the launch
            checklist.
          </p>
        </div>
      </div>
      <div
        id={cardId}
        class="gs-card"
        data-open={open() ? "" : undefined}
        data-fresh={place().fresh ? "" : undefined}
        aria-hidden={!open()}
        style={{ translate: `${place().x}px ${place().y}px` }}
        onpointerenter={() => clearTimeout(timer())}
        onpointerleave={closeSoon}
      >
        <span class="gs-card-avatar" aria-hidden>
          {shownPerson.name
            .split(" ")
            .map((part) => part[0])
            .join("")}
        </span>
        <span class="gs-card-name">{shownPerson.name}</span>
        <span class="gs-card-role">{shownPerson.role}</span>
        <span class="gs-card-time">{shownPerson.time}</span>
      </div>
    </div>
  );
}

const tiles: Tile[] = [
  {
    id: "motion-hold",
    title: "Hold to delete.",
    blurb: "Let go early and nothing happens.",
    tone: "paper",
    Demo: HoldToDelete,
  },
  {
    id: "motion-sheet",
    title: "Pull the sheet up.",
    blurb: "Three resting heights; a flick can skip one.",
    size: "tall",
    tone: "sky",
    Demo: MapSheet,
  },
  {
    id: "motion-guests",
    title: "Add guests quickly.",
    blurb: "Hold a button and the count speeds up.",
    tone: "butter",
    Demo: GuestStepper,
  },
  {
    id: "motion-wheel",
    title: "Spin to the hour.",
    blurb: "Flick a wheel, or use the arrow keys.",
    tone: "ink",
    Demo: AlarmWheels,
  },
  {
    id: "motion-mentions",
    title: "Tap opens, hover previews.",
    blurb: "Mentions adapt to a mouse, a finger or the keys.",
    size: "wide",
    Demo: MentionPreviews,
  },
];

export { tiles };
