import {
  bindDrag,
  connectMessage,
  createChange,
  createConnect,
  createLasso,
  createResize,
  css,
  definePrimitive,
  dragThreshold,
  live,
  type ConnectDraft,
  type LassoDraft,
  type ResizeBox,
  type ResizeDraft,
  type ResizeHandle,
} from "@ui-sdk/core";
import {
  createVelocityTracker,
  rubberBand,
  solveSpring,
} from "@ui-sdk/core/gesture";
import {
  clamp,
  scrubTo,
  stepBy,
  stepFromKey,
  type NumberRange,
} from "@ui-sdk/core/number";
import { atom, untrack, watch } from "ilha";
import type { JSX } from "ilha/jsx-runtime";

import {
  createParts,
  providePrimitive,
  usePrimitive,
} from "../../src/primitive.ts";
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from "../../src/slider.tsx";
// Ported from vercel-labs/ui apps/docs/app/sink/tiles/drag.tsx (Apache-2.0). React -> Ilha; behavior and styling unchanged.
import {
  ArrowCounterClockwiseIcon,
  BracketsCurlyIcon,
  ChatCircleIcon,
  CheckCircleIcon,
  CheckIcon,
  CreditCardIcon,
  FileCssIcon,
  FileMdIcon,
  FileTsIcon,
  FileTsxIcon,
  ImagesIcon,
  LockSimpleIcon,
  MapTrifoldIcon,
  NotebookIcon,
  NotePencilIcon,
  SidebarSimpleIcon,
  WavesIcon,
  XIcon,
} from "../icons";
import type { IconProps as Icon } from "../icons";
import type { Tile } from "../types";

/** A renderable icon component: the concrete icons in `../icons` all take `IconProps`. */
type IconComponent = (props: Icon) => JSX.Element;

/** Native pointer event with a typed `currentTarget` (Ilha has no synthetic events). */
type ButtonPointer = Omit<PointerEvent, "currentTarget"> & {
  readonly currentTarget: HTMLButtonElement;
};
type DivPointer = Omit<PointerEvent, "currentTarget"> & {
  readonly currentTarget: HTMLDivElement;
};
type ButtonKey = Omit<KeyboardEvent, "currentTarget"> & {
  readonly currentTarget: HTMLButtonElement;
};
type DivKey = Omit<KeyboardEvent, "currentTarget"> & {
  readonly currentTarget: HTMLDivElement;
};

const reduced = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Runs a 1D spring from `from` to `to`, painting each frame. Jumps to the end with reduced motion. */
function spring(
  from: number,
  to: number,
  velocity: number,
  paint: (value: number) => void,
  { response = 0.42, damping = 0.82 } = {}
) {
  if (reduced() || Math.abs(from - to) < 0.5) {
    paint(to);
    return () => {};
  }
  const solver = solveSpring(response, damping, from - to, velocity);
  const start = performance.now();
  let frame = 0;
  const tick = (now: number) => {
    const t = now - start;
    const offset = solver.position(t);
    if (
      (Math.abs(offset) < 0.3 && Math.abs(solver.velocity(t)) < 0.01) ||
      t > 1500
    ) {
      return paint(to);
    }
    paint(to + offset);
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}

function useWidth<T extends HTMLElement>() {
  const width = atom(0);
  const state = atom.lazy(
    () => ({
      el: null as T | null,
      disconnect: undefined as (() => void) | undefined,
    }),
    { snapshot: false }
  );
  watch.once(() => () => {
    state().disconnect?.();
  });
  const ref = (node: T | null) => {
    const box = state();
    if (node === box.el) {
      return;
    }
    box.disconnect?.();
    box.disconnect = undefined;
    box.el = node;
    if (!node) {
      return;
    }
    const write = () => {
      const next = node.clientWidth;
      if (next > 0 && next !== untrack(() => width())) {
        width.set(next);
      }
    };
    const observer = new ResizeObserver(write);
    observer.observe(node);
    write();
    box.disconnect = () => observer.disconnect();
  };
  return [ref, width] as const;
}

/* 1. The dragging sidebar: resize between a min and max, ease into collapsing below it */

type SidebarState = {
  width: number;
  opened: number;
  draft: number | null;
  landing: number | null;
  room: number;
};

const sidebarLimits = (room: number) =>
  room < 440
    ? { min: 112, max: clamp(room - 132, 128, 190) }
    : { min: 168, max: clamp(room - 236, 200, 300) };

const widthAt = (pointer: number, { min, max }: { min: number; max: number }) =>
  pointer >= min
    ? {
        value: Math.min(max, Math.round(pointer)),
        point: undefined as number | undefined,
      }
    : scrubTo(
        pointer,
        {
          min: 0,
          max: min,
          step: 1,
          snap: { points: [0, min], threshold: min / 2 },
        },
        { ease: true }
      );

const sidebar = definePrimitive({
  name: "dg-sidebar",
  state: (): SidebarState => ({
    width: 216,
    opened: 216,
    draft: null,
    landing: null,
    room: 560,
  }),
  api: (context) => {
    const { store } = context;
    const limits = () => sidebarLimits(store.get().room);
    const resize = (width: number) =>
      store.set(width ? { width, opened: width } : { width: 0 });
    let stop: (() => void) | undefined;
    context.onDestroy(() => stop?.());
    return {
      toggle() {
        const { width, opened } = store.get();
        resize(width ? 0 : opened);
      },
      pointerdown(event: PointerEvent, el: HTMLElement) {
        const root = context.element("root");
        if (event.button !== 0 || !root) {
          return;
        }
        stop?.();
        const left = root.getBoundingClientRect().left + root.clientLeft;
        // Where on the handle it was grabbed, so the edge doesn't jump to the pointer.
        const grab = event.clientX - left - store.get().width;
        stop = bindDrag(el, event, {
          threshold: dragThreshold,
          cancelOnEscape: true,
          onMove: ({ x }) => {
            const { value, point } = widthAt(x - left - grab, limits());
            store.set({ draft: value, landing: point ?? null });
          },
          onEnd: (_end, canceled) => {
            const { draft, landing } = store.get();
            stop = undefined;
            store.set({ draft: null, landing: null });
            if (!canceled && draft !== null) {
              resize(Math.round(landing ?? draft));
            }
          },
        });
      },
      keydown(event: KeyboardEvent) {
        const { width, opened } = store.get();
        const { min, max } = limits();
        const step = event.shiftKey ? 48 : 16;
        const next =
          event.key === "Enter"
            ? width
              ? 0
              : opened
            : event.key === "ArrowLeft"
              ? width - step < min
                ? 0
                : width - step
              : event.key === "ArrowRight"
                ? width
                  ? Math.min(max, width + step)
                  : min
                : event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? max
                    : undefined;
        if (next === undefined) {
          return;
        }
        event.preventDefault();
        resize(next);
      },
    };
  },
  slots: (slot) => ({
    root: slot({
      state: (state) => ({
        shown: Math.round(state.draft ?? state.width),
        committed: state.width,
        landing: state.landing,
        dragging: state.draft !== null,
        min: sidebarLimits(state.room).min,
      }),
      attrs: (state) => {
        const shown = state.draft ?? state.width;
        return {
          style: `--dg-side:${shown}px;--dg-side-min:${sidebarLimits(state.room).min}px`,
          "data-collapsed": shown === 0 ? "" : undefined,
          "data-dragging": state.draft !== null ? "" : undefined,
          "data-landing":
            state.landing === null
              ? undefined
              : state.landing
                ? "open"
                : "collapsed",
        };
      },
      bind: (el, part) => {
        let first = true;
        const write = () => {
          const room = el.clientWidth;
          if (!room) {
            return;
          }
          const { min, max } = sidebarLimits(room);
          const { width, opened } = part.store.get();
          // A phone gets a narrower sidebar to start with, so the note still reads.
          const start = first && room < 440 ? min + 28 : width;
          const reopen = first && start ? start : opened;
          first = false;
          part.store.set({
            room,
            width: start ? clamp(start, min, max) : 0,
            opened: clamp(reopen, min, max),
          });
        };
        const observer = new ResizeObserver(write);
        observer.observe(el);
        write();
        return () => observer.disconnect();
      },
    }),
    divider: slot({
      attrs: (state) => {
        const { min, max } = sidebarLimits(state.room);
        const width = Math.round(state.draft ?? state.width);
        return {
          role: "separator",
          tabindex: "0",
          "aria-label": "Resize sidebar",
          "aria-orientation": "vertical",
          "aria-valuenow": String(width),
          "aria-valuemin": "0",
          "aria-valuemax": String(max),
          "aria-valuetext": width ? `${width} pixels` : "Collapsed",
          "aria-keyshortcuts": "Enter ArrowLeft ArrowRight",
          "data-edge":
            width === 0
              ? "closed"
              : width >= max
                ? "max"
                : width <= min
                  ? "min"
                  : undefined,
          style: "touch-action:none",
        };
      },
      on: {
        pointerdown: (event, { el, api }) => api.pointerdown(event, el!),
        keydown: (event, { api }) => api.keydown(event),
      },
    }),
    toggle: slot({
      attrs: (state) => ({
        type: "button",
        "aria-label": state.width ? "Hide sidebar" : "Show sidebar",
        "aria-expanded": String(state.width > 0),
      }),
      press: ({ api }) => api.toggle(),
    }),
  }),
});

const SidebarParts = createParts(sidebar, {
  root: "div",
  divider: "div",
  toggle: "button",
});

const NAV: {
  label: string;
  icon: IconComponent;
  count: number;
  active?: boolean;
}[] = [
  { label: "All notes", icon: NotePencilIcon, count: 24 },
  { label: "Field logs", icon: NotebookIcon, count: 9, active: true },
  { label: "Specimens", icon: ImagesIcon, count: 31 },
  { label: "Site maps", icon: MapTrifoldIcon, count: 4 },
];

const COUNTS = [3, 4, 4, 6, 8, 7, 11, 12, 14];

function sidebarHint(
  shown: number,
  committed: number,
  landing: number | null,
  dragging: boolean,
  min: number
) {
  if (landing === 0) {
    return { text: "Release to collapse", tone: "fold" };
  }
  if (landing) {
    return {
      text: committed
        ? `Release to rest at ${min} px`
        : `Release to open at ${min} px`,
      tone: "open",
    };
  }
  if (dragging) {
    return { text: `${shown} px`, tone: "size" };
  }
  if (!committed) {
    return { text: "Drag the edge right to open", tone: "idle" };
  }
  return { text: "Drag the edge, or press Enter on it", tone: "idle" };
}

function SidebarDemo() {
  return (
    <div class="dg-fill">
      <SidebarParts.Root class="dg-side">
        {({ shown, committed, landing, dragging, min }) => {
          const hint = sidebarHint(shown, committed, landing, dragging, min);
          return (
            <>
              <nav
                class="dg-side-nav"
                aria-label="Notebook"
                inert={committed === 0 && !dragging}
              >
                <div class="dg-side-inner">
                  <p class="dg-side-space">
                    <span class="dg-side-mark" aria-hidden>
                      <WavesIcon size={16} weight="fill" />
                    </span>
                    Cove survey
                  </p>
                  <ul class="dg-side-list">
                    {NAV.map(({ label, icon: NavIcon, count, active }) => (
                      <li
                        key={label}
                        class="dg-side-item"
                        data-active={active ? "" : undefined}
                      >
                        <NavIcon size={16} weight="fill" aria-hidden />
                        <span class="dg-side-label">{label}</span>
                        <span class="dg-side-count">{count}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </nav>
              <SidebarParts.Divider class="dg-side-handle">
                <span class="dg-side-grip" aria-hidden />
              </SidebarParts.Divider>
              <section class="dg-side-main" aria-label="Note">
                <header class="dg-side-bar">
                  <SidebarParts.Toggle class="dg-side-toggle">
                    <SidebarSimpleIcon size={16} weight="fill" />
                  </SidebarParts.Toggle>
                  <span class="dg-side-crumb">Field logs</span>
                  <span
                    class="dg-side-width"
                    data-hidden={shown === 0 ? "" : undefined}
                  >
                    {shown ? `${shown} px` : "Hidden"}
                  </span>
                </header>
                <article class="dg-side-doc">
                  <p class="dg-side-meta">Nov 3 · Low tide 06:42</p>
                  <h3 class="dg-side-title">Ochre sea stars return</h3>
                  <p class="dg-side-text">
                    Fourteen adults on the north ledge of transect B, up from
                    three in March. Most sit just under the kelp line, out of
                    the afternoon sun.
                  </p>
                  <figure class="dg-side-chart">
                    <span class="dg-side-bars" aria-hidden>
                      {COUNTS.map((count, index) => (
                        <span
                          key={index}
                          style={{ height: `${(count / 14) * 100}%` }}
                        />
                      ))}
                    </span>
                    <figcaption>Adults counted, March to November</figcaption>
                  </figure>
                </article>
                <p
                  class="dg-side-hint"
                  data-tone={hint.tone}
                  aria-live="polite"
                >
                  {hint.text}
                </p>
              </section>
            </>
          );
        }}
      </SidebarParts.Root>
    </div>
  );
}

/* 2. Swipe to dismiss: a live state shows whether letting go dismisses */

type Toast = {
  id: string;
  icon: IconComponent;
  hue: number;
  title: string;
  body: string;
  time: string;
};

const TOASTS: Toast[] = [
  {
    id: "build",
    icon: CheckCircleIcon,
    hue: 150,
    title: "Build passed",
    body: "web-app · main · 2m 14s",
    time: "now",
  },
  {
    id: "comment",
    icon: ChatCircleIcon,
    hue: 250,
    title: "Mara Ilunga",
    body: "Can we move the legend under the map?",
    time: "4m",
  },
  {
    id: "payout",
    icon: CreditCardIcon,
    hue: 75,
    title: "Payout sent",
    body: "$2,316.40 to account ending 0932",
    time: "1h",
  },
];

const DISMISS_AT = 0.3;

function SwipeToast({
  toast,
  onDismiss,
}: {
  toast: Toast;
  onDismiss: (byButton: boolean) => void;
}) {
  const offset = atom(0);
  const dragging = atom(false);
  const dismissing = atom(false);
  const leaving = atom(false);
  let card: HTMLDivElement | null = null;
  const stop = atom.lazy(
    () => ({ fn: undefined as (() => void) | undefined }),
    {
      snapshot: false,
    }
  );
  const timer = atom(0, { snapshot: false });
  watch.once(() => () => {
    stop().fn?.();
    clearTimeout(timer());
  });

  const dismiss = (side: number, byButton: boolean) => {
    const width = card?.offsetWidth ?? 260;
    offset.set((side || 1) * (width + 16));
    leaving.set(true);
    timer.set(
      window.setTimeout(() => onDismiss(byButton), reduced() ? 0 : 440)
    );
  };

  const pointerdown = (event: DivPointer) => {
    if (
      event.button !== 0 ||
      leaving() ||
      (event.target as Element).closest("button")
    ) {
      return;
    }
    const width = event.currentTarget.offsetWidth;
    // One snap point at 0: within 30% of the width there's a point to go back to; past it, none.
    const keeps = {
      min: -width * 2,
      max: width * 2,
      step: 1,
      snap: { points: [0], threshold: width * DISMISS_AT },
    };
    const startX = event.clientX;
    let moved = 0;
    stop().fn?.();
    stop.set({
      fn: bindDrag(event.currentTarget, event, {
        threshold: dragThreshold,
        cancelOnEscape: true,
        onStart: () => dragging.set(true),
        onMove: ({ x }) => {
          moved = x - startX;
          offset.set(moved);
          dismissing.set(scrubTo(moved, keeps).point === undefined);
        },
        onEnd: (_end, canceled) => {
          stop.set({ fn: undefined });
          dragging.set(false);
          dismissing.set(false);
          if (!canceled && scrubTo(moved, keeps).point === undefined) {
            dismiss(Math.sign(moved), false);
          } else {
            offset.set(0);
          }
        },
      }),
    });
  };

  const ToastIcon = toast.icon;
  const side = offset() < 0 ? "end" : "start";
  return (
    <li class="dg-toast-row" data-leaving={leaving() ? "" : undefined}>
      <div class="dg-toast-slot">
        <div
          aria-hidden
          class="dg-toast-behind"
          data-side={side}
          data-dismissing={dismissing() || leaving() ? "" : undefined}
          style={{
            width: `${Math.abs(offset()) + 18}px`,
            visibility: offset() === 0 && !dragging() ? "hidden" : undefined,
          }}
        >
          <span>
            {dismissing() || leaving() ? "Release to dismiss" : "Dismiss"}
          </span>
        </div>
        <div
          ref={(el) => {
            card = el;
          }}
          class="dg-toast"
          data-dragging={dragging() ? "" : undefined}
          data-dismissing={dismissing() ? "" : undefined}
          onpointerdown={pointerdown}
          style={{ translate: `${offset()}px 0` }}
        >
          <span
            class="dg-toast-icon"
            style={{ "--dg-hue": toast.hue }}
            aria-hidden
          >
            <ToastIcon size={16} weight="fill" />
          </span>
          <span class="dg-toast-text">
            <span class="dg-toast-head">
              <span class="dg-toast-title">{toast.title}</span>
              <span class="dg-toast-time">{toast.time}</span>
            </span>
            <span class="dg-toast-body">{toast.body}</span>
          </span>
          <button
            type="button"
            class="dg-toast-close"
            aria-label={`Dismiss ${toast.title}`}
            onclick={() => dismiss(1, true)}
          >
            <XIcon size={14} weight="bold" />
          </button>
        </div>
      </div>
    </li>
  );
}

function ToastsDemo() {
  const toasts = atom(TOASTS);
  // Set once a toast comes back, so returning toasts fade in; the first paint doesn't animate.
  const returned = atom(false);
  let list: HTMLUListElement | null = null;
  let again: HTMLButtonElement | null = null;
  const refocus = atom<number | null>(null, { snapshot: false });
  // The source runs this layout effect after every paint (no dep array), so
  // schedule the focus check after each render's morph; watch.once covers mount.
  const focusReturn = () => {
    const at = refocus();
    if (at === null) {
      return;
    }
    refocus.set(null);
    const buttons =
      list?.querySelectorAll<HTMLButtonElement>(".dg-toast-close");
    const next = buttons?.[Math.min(at, buttons.length - 1)];
    (next ?? again)?.focus();
  };
  queueMicrotask(focusReturn);
  watch.once(() => {
    focusReturn();
  });
  const missing = TOASTS.length - toasts().length;
  return (
    <div class="dg-toasts" data-round={returned() ? "" : undefined}>
      <header class="dg-toasts-head">
        <p class="dg-toasts-time">8:15</p>
        <p class="dg-toasts-date">Tuesday, November 3</p>
      </header>
      <ul
        aria-label="Notifications"
        class="dg-toasts-list"
        ref={(el) => {
          list = el;
        }}
      >
        {toasts().map((toast, index) => (
          <SwipeToast
            key={toast.id}
            toast={toast}
            onDismiss={(byButton) => {
              if (byButton) {
                refocus.set(index);
              }
              toasts.update((current) =>
                current.filter((candidate) => candidate.id !== toast.id)
              );
            }}
          />
        ))}
        {toasts().length === 0 ? (
          <li class="dg-toasts-empty">Nothing new since 8:00</li>
        ) : null}
      </ul>
      <button
        ref={(el) => {
          again = el;
        }}
        type="button"
        class="b-btn dg-toasts-again"
        data-shown={missing ? "" : undefined}
        tabindex={missing ? 0 : -1}
        aria-hidden={missing ? undefined : true}
        onclick={() => {
          returned.set(true);
          toasts.set(TOASTS);
        }}
      >
        <ArrowCounterClockwiseIcon size={16} weight="bold" />
        Show again
      </button>
    </div>
  );
}

/* 3. Reorder tabs: slot edges are snap points, the others slide aside */

const FILES = {
  button: {
    name: "Button.tsx",
    icon: FileTsxIcon,
    path: "src/components",
    line: 'export function Button({ tone = "neutral" }) {',
  },
  tokens: {
    name: "tokens.css",
    icon: FileCssIcon,
    path: "src/styles",
    line: "--radius-control: 10px;",
  },
  changelog: {
    name: "CHANGES.md",
    icon: FileMdIcon,
    path: "docs",
    line: "## 2.4.0 · Focus rings follow the accent",
  },
  vite: {
    name: "index.ts",
    icon: FileTsIcon,
    path: "src",
    line: 'export { Button } from "./components/Button"',
  },
  tsconfig: {
    name: "tsconfig.json",
    icon: BracketsCurlyIcon,
    path: "app",
    line: '"moduleResolution": "bundler",',
  },
};

type FileKey = keyof typeof FILES;
type TabDrag = {
  key: FileKey;
  left: number;
  target: number;
  others: FileKey[];
  widths: Record<string, number>;
};

const TAB_GAP = 2;
const TAB_PAD = 3;

const insert = <T,>(others: T[], key: T, at: number) => [
  ...others.slice(0, at),
  key,
  ...others.slice(at),
];

const nearestIndex = (points: number[], value: number) =>
  points.reduce(
    (best, point, index) =>
      Math.abs(point - value) < Math.abs(points[best] - value) ? index : best,
    0
  );

const lefts = (order: FileKey[], widths: Record<string, number>) =>
  order.reduce<number[]>(
    (all, _key, index) => [
      ...all,
      index ? all[index - 1] + widths[order[index - 1]] + TAB_GAP : 0,
    ],
    []
  );

/** A line of code, with strings and a few keywords tinted. */
function Code({ text }: { text: string }) {
  return (
    <code class="dg-code">
      {text.split(/("[^"]*")/).map((piece, index) =>
        piece.startsWith('"') ? (
          <span key={index} class="dg-code-string">
            {piece}
          </span>
        ) : (
          piece.split(/\b(export|default|function)\b/).map((word, inner) =>
            /^(export|default|function)$/.test(word) ? (
              <span key={`${index}-${inner}`} class="dg-code-key">
                {word}
              </span>
            ) : (
              word
            )
          )
        )
      )}
    </code>
  );
}

function TabsDemo() {
  const order = atom(Object.keys(FILES) as FileKey[]);
  const selected = atom<FileKey>("button");
  const drag = atom<TabDrag | null>(null);
  const elements = atom(new Map<FileKey, HTMLButtonElement>(), {
    snapshot: false,
  });
  const last = atom(new Map<FileKey, number>(), { snapshot: false });
  const refocus = atom<FileKey | null>(null, { snapshot: false });
  const stop = atom.lazy(
    () => ({ fn: undefined as (() => void) | undefined }),
    {
      snapshot: false,
    }
  );
  watch.once(() => () => {
    stop().fn?.();
  });

  // Tabs that changed place slide there, so a drop or an Alt+arrow move settles instead of jumping.
  // The source runs this layout effect after every paint (no dep array), so
  // schedule the diff after each render's morph; watch.once covers mount.
  const settle = () => {
    const next = new Map<FileKey, number>();
    const calm = reduced();
    const d = drag();
    for (const [key, el] of elements()) {
      const at = el.offsetLeft;
      next.set(key, at);
      const was = last().get(key);
      if (d || calm || was === undefined || Math.abs(was - at) < 0.5) {
        continue;
      }
      el.animate([{ translate: `${was - at}px 0` }, { translate: "0 0" }], {
        duration: 220,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      });
    }
    last.set(next);
    const focus = refocus();
    if (focus) {
      elements().get(focus)?.focus();
      refocus.set(null);
    }
  };
  queueMicrotask(settle);
  watch.once(() => {
    settle();
  });

  const pointerdown = (event: ButtonPointer, key: FileKey) => {
    if (event.button !== 0) {
      return;
    }
    const current = order();
    const widths = Object.fromEntries(
      current.map((candidate) => [
        candidate,
        elements().get(candidate)!.getBoundingClientRect().width,
      ])
    );
    const others = current.filter((candidate) => candidate !== key);
    const slots = lefts([...others, key], widths);
    const start = lefts(current, widths)[current.indexOf(key)] - event.clientX;
    let latest: TabDrag | null = null;
    stop().fn?.();
    stop.set({
      fn: bindDrag(event.currentTarget, event, {
        threshold: dragThreshold,
        cancelOnEscape: true,
        onMove: ({ x, event: move }) => {
          const { value: left } = scrubTo(
            start + x,
            {
              min: 0,
              max: slots[slots.length - 1],
              step: 1,
              snap: { points: slots, threshold: 12 },
            },
            { snap: !(move.metaKey || move.ctrlKey) }
          );
          latest = {
            key,
            left,
            target: nearestIndex(slots, left),
            others,
            widths,
          };
          drag.set(latest);
        },
        onEnd: (_end, canceled) => {
          stop.set({ fn: undefined });
          if (latest && !canceled) {
            order.set(insert(latest.others, latest.key, latest.target));
          }
          drag.set(null);
        },
      }),
    });
  };

  const keydown = (event: ButtonKey, key: FileKey) => {
    const dir =
      getComputedStyle(event.currentTarget).direction === "rtl" ? "rtl" : "ltr";
    const move = stepFromKey(event, { arrows: "horizontal", dir });
    if (!move) {
      return;
    }
    event.preventDefault();
    const current = order();
    const index = stepBy(current.indexOf(key), move, {
      min: 0,
      max: current.length - 1,
      step: 1,
    });
    if (event.altKey) {
      order.set(
        insert(
          current.filter((candidate) => candidate !== key),
          key,
          index
        )
      );
      refocus.set(key);
      return;
    }
    selected.set(current[index]);
    elements().get(current[index])?.focus();
  };

  const current = order();
  const d = drag();
  const shown = d ? insert(d.others, d.key, d.target) : current;
  const placed = d ? lefts(shown, d.widths) : [];
  const file = FILES[selected()];
  const SelectedIcon = file.icon;
  return (
    <div class="dg-tabs">
      <div class="dg-tabs-scroll">
        <div
          role="tablist"
          aria-label="Open files"
          class="dg-tablist"
          data-dragging={d ? "" : undefined}
          style={
            d
              ? {
                  width: `${placed[placed.length - 1] + d.widths[shown[shown.length - 1]] + TAB_PAD * 2}px`,
                }
              : undefined
          }
        >
          {shown.map((key, index) => {
            const TabIcon = FILES[key].icon;
            return (
              <button
                key={key}
                ref={(el) => {
                  if (el) {
                    elements().set(key, el);
                  } else {
                    elements().delete(key);
                  }
                }}
                type="button"
                role="tab"
                id={`dg-tab-${key}`}
                aria-selected={key === selected()}
                aria-controls="dg-tab-panel"
                aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
                tabindex={key === selected() ? 0 : -1}
                class="dg-tab"
                data-moving={d?.key === key ? "" : undefined}
                onpointerdown={(event) => pointerdown(event, key)}
                onkeydown={(event) => keydown(event, key)}
                onclick={() => selected.set(key)}
                style={
                  d
                    ? {
                        left: `${(d.key === key ? d.left : placed[index]) + TAB_PAD}px`,
                      }
                    : undefined
                }
              >
                <TabIcon size={14} weight="fill" aria-hidden />
                {FILES[key].name}
              </button>
            );
          })}
        </div>
      </div>
      <div
        role="tabpanel"
        id="dg-tab-panel"
        aria-labelledby={`dg-tab-${selected()}`}
        class="dg-tabs-panel"
      >
        <p class="dg-tabs-path">
          <SelectedIcon size={14} weight="fill" aria-hidden />
          <span>
            {file.path} / <strong>{file.name}</strong>
          </span>
          <span class="dg-tabs-pos">
            Tab {current.indexOf(selected()) + 1} of {current.length}
          </span>
        </p>
        <p class="dg-tabs-line">
          <span class="dg-tabs-num" aria-hidden>
            1
          </span>
          <Code text={file.line} />
        </p>
      </div>
      <p class="dg-tabs-hint">
        <span>
          <kbd>⌘</kbd> while dragging places a tab freely
        </span>
        <span>
          <kbd>⌥</kbd>
          <kbd>←</kbd>
          <kbd>→</kbd> moves the focused tab
        </span>
      </p>
    </div>
  );
}

/* 4. Song timeline: the playhead snaps to section starts within 1.5 s */

const SECTIONS = [
  { at: 0, label: "Intro", hue: 250 },
  { at: 9.5, label: "Verse", hue: 195 },
  { at: 24, label: "Chorus", hue: 70 },
  { at: 38.5, label: "Bridge", hue: 150 },
  { at: 52, label: "Outro", hue: 25 },
];
const SONG = 60;
const songRange: NumberRange = {
  min: 0,
  max: SONG,
  step: 0.1,
  largeStep: 5,
  snap: { points: SECTIONS.map((section) => section.at), threshold: 1.5 },
};

const clock = (time: number) =>
  `${Math.floor(time / 60)}:${(time % 60).toFixed(1).padStart(4, "0")}`;
const sectionAt = (time: number) =>
  SECTIONS.reduce(
    (found, section) => (section.at <= time ? section : found),
    SECTIONS[0]
  );
const percent = (time: number) => `${(time / SONG) * 100}%`;

// A waveform that reads like the arrangement: quiet intro, a loud chorus, a fading outro.
const BARS = Array.from({ length: 120 }, (_, index) => {
  const time = ((index + 0.5) / 120) * SONG;
  const section = sectionAt(time);
  const energy = {
    Intro: 0.32,
    Verse: 0.56,
    Chorus: 0.9,
    Bridge: 0.48,
    Outro: 0.5 - (time - 52) / 20,
  }[section.label]!;
  const noise = Math.abs(Math.sin(index * 12.9898) * 43758.5453) % 1;
  const pulse = 0.72 + 0.28 * Math.sin(index * 0.9);
  return {
    height: Math.max(0.08, energy * (0.55 + 0.45 * noise) * pulse),
    hue: section.hue,
  };
});

function Waveform() {
  return (
    <svg
      class="dg-wave"
      viewBox="0 0 120 40"
      {...{ preserveAspectRatio: "none" }}
      aria-hidden
    >
      {BARS.map((bar, index) => (
        <rect
          key={index}
          x={index + 0.18}
          width={0.64}
          y={(20 - bar.height * 19).toFixed(3)}
          height={(bar.height * 38).toFixed(3)}
          style={{ fill: `oklch(0.78 0.12 ${bar.hue})` }}
        />
      ))}
    </svg>
  );
}

function TimelineDemo() {
  const time = atom(17);
  const section = SECTIONS.find((candidate) => candidate.at === time());
  const current = sectionAt(time());
  return (
    <Slider
      class="dg-tl"
      value={time()}
      min={0}
      max={SONG}
      step={0.1}
      largeStep={5}
      format={(value) => {
        const on = SECTIONS.find((candidate) => candidate.at === value);
        return on ? `${clock(value)}, ${on.label}` : clock(value);
      }}
      onValueChange={(next, details) => {
        const value = next as number;
        const event = details.event as
          | (KeyboardEvent & PointerEvent)
          | undefined;
        const free = !!(event?.metaKey || event?.ctrlKey);
        const move =
          details.reason === "step-key" && event ? stepFromKey(event) : null;
        if (move) {
          time.set(stepBy(time(), move, songRange, { snap: !free }));
        } else {
          time.set(scrubTo(value, songRange, { snap: !free }).value);
        }
      }}
      style={{ "--dg-played": percent(time()) }}
    >
      <div class="dg-tl-head">
        <p class="dg-tl-lcd" aria-hidden>
          <span class="dg-tl-clock">{clock(time())}</span>
          <span class="dg-tl-total">/ 1:00.0</span>
        </p>
        <p class="dg-tl-section" data-on={section ? "" : undefined}>
          <span
            class="dg-tl-dot"
            style={{ "--dg-hue": current.hue }}
            aria-hidden
          />
          {section ? section.label : `In ${current.label}`}
        </p>
        <p class="dg-tl-meta">
          <span class="dg-tl-track">Glasshouse · demo 3</span>
          <span class="dg-tl-free">
            <kbd>⌘</kbd> scrubs freely
          </span>
        </p>
      </div>
      <SliderControl class="dg-tl-control">
        <div class="dg-tl-art" aria-hidden>
          <div class="dg-tl-lanes">
            {SECTIONS.map((candidate, index) => (
              <span
                key={candidate.label}
                class="dg-tl-lane"
                data-active={candidate === section ? "" : undefined}
                style={{
                  left: percent(candidate.at),
                  width: percent(
                    (SECTIONS[index + 1]?.at ?? SONG) - candidate.at
                  ),
                  "--dg-hue": candidate.hue,
                }}
              >
                {candidate.label}
              </span>
            ))}
          </div>
          <div class="dg-tl-waves">
            <Waveform />
            <div class="dg-tl-played">
              <Waveform />
            </div>
          </div>
        </div>
        <SliderTrack class="dg-tl-track-rail">
          <SliderIndicator class="dg-tl-fill" />
          <SliderThumb aria-label="Playhead" class="dg-tl-head-thumb">
            <span class="dg-tl-cap" aria-hidden />
          </SliderThumb>
        </SliderTrack>
      </SliderControl>
      <div class="dg-tl-ruler" aria-hidden>
        {["0:00", "0:15", "0:30", "0:45", "1:00"].map((mark) => (
          <span key={mark}>{mark}</span>
        ))}
      </div>
    </Slider>
  );
}

/* 5. Rubber band: a day-by-day pager that resists past its ends and springs home */

const DAYS = [
  {
    day: "Day 1 · Fri",
    title: "Ballarò market",
    detail: "Arancine by 10:00",
    art: "a",
  },
  {
    day: "Day 2 · Sat",
    title: "Scala dei Turchi",
    detail: "Swim before the crowds",
    art: "b",
  },
  {
    day: "Day 3 · Sun",
    title: "Etna at dusk",
    detail: "Cable car up at 16:30",
    art: "c",
  },
];
const PEEK = 18;
const CARD_GAP = 10;

function BandDemo() {
  const [viewport, width] = useWidth<HTMLDivElement>();
  const page = atom(0);
  const dragging = atom(false);
  const speed = atom<number | null>(null);
  const refs = atom.lazy(
    () => ({
      track: null as HTMLDivElement | null,
      position: PEEK,
      cancel: () => {},
      stop: undefined as (() => void) | undefined,
      tracker: createVelocityTracker({ maxSpeed: 4 }),
    }),
    { snapshot: false }
  );
  watch.once(() => () => {
    refs().cancel();
    refs().stop?.();
  });

  const cardFor = (w: number) => Math.max(120, w - PEEK * 2);
  const card = cardFor(width());
  const restAt = (index: number, w = untrack(() => width())) =>
    PEEK - index * (cardFor(w) + CARD_GAP);

  const paint = (x: number) => {
    const r = refs();
    r.position = x;
    r.track?.style.setProperty("--dg-x", `${x}px`);
  };
  const settle = (index: number, velocity: number) => {
    const r = refs();
    r.cancel();
    r.cancel = spring(r.position, restAt(index), velocity, paint);
  };
  // Keep the page in place when the tile changes size.
  watch(width, (w) => {
    if (!w) {
      return;
    }
    const p = untrack(() => page());
    refs().cancel();
    paint(restAt(p, w));
    // Only a new width should snap it; page changes settle with a spring.
  });

  const go = (index: number, velocity: number) => {
    page.set(index);
    settle(index, velocity);
  };

  const down = (event: DivPointer) => {
    if (event.button !== 0) {
      return;
    }
    const r = refs();
    r.cancel();
    r.tracker.reset();
    const from = r.position;
    const startX = event.clientX;
    const startPage = untrack(() => page());
    r.stop?.();
    r.stop = bindDrag(event.currentTarget, event, {
      threshold: dragThreshold,
      cancelOnEscape: true,
      onStart: () => dragging.set(true),
      onMove: ({ x, event: move }) => {
        const raw = from + x - startX;
        const w = untrack(() => width()) || 280;
        const first = restAt(0, w);
        const final = restAt(DAYS.length - 1, w);
        // Past either end, the pull shows less and less of itself.
        const shown =
          raw > first
            ? first + rubberBand(raw - first, w)
            : raw < final
              ? final - rubberBand(final - raw, w)
              : raw;
        r.tracker.add(move.timeStamp, shown);
        paint(shown);
      },
      onEnd: (end, canceled) => {
        r.stop = undefined;
        dragging.set(false);
        const velocity = canceled ? 0 : r.tracker.velocity(end.timeStamp);
        if (!canceled) {
          speed.set(velocity);
        }
        const w = untrack(() => width()) || 280;
        const p = cardFor(w) + CARD_GAP;
        const moved = r.position - restAt(startPage, w);
        const flick = Math.abs(velocity) > 0.35 ? -Math.sign(velocity) : 0;
        const far = Math.abs(moved) > p / 2 ? -Math.sign(moved) : 0;
        const next = canceled
          ? startPage
          : clamp(startPage + (flick || far), 0, DAYS.length - 1);
        go(next, velocity);
      },
    });
  };

  const keydown = (event: DivKey) => {
    const step =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) {
      return;
    }
    event.preventDefault();
    const current = page();
    const next = current + step;
    // At an end, a key nudges past it, so the edge still answers.
    if (next < 0 || next >= DAYS.length) {
      settle(current, -step * 1.1);
    } else {
      go(next, 0);
    }
  };

  return (
    <div class="dg-band">
      <div
        ref={viewport}
        class="dg-band-view"
        role="group"
        aria-roledescription="carousel"
        aria-label="Sicily itinerary"
        tabindex={0}
        data-dragging={dragging() ? "" : undefined}
        style={{ "--dg-card": `${card}px` }}
        onpointerdown={down}
        onkeydown={keydown}
      >
        <div
          ref={(el) => {
            const r = refs();
            r.track = el;
            if (el) {
              el.style.setProperty("--dg-x", `${r.position}px`);
            }
          }}
          class="dg-band-track"
          data-morph-preserve="style"
        >
          {DAYS.map((day, index) => (
            <article
              key={day.title}
              class="dg-band-card"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${DAYS.length}`}
              aria-hidden={index !== page()}
            >
              <span class="dg-band-art" data-art={day.art} aria-hidden />
              <span class="dg-band-day">{day.day}</span>
              <span class="dg-band-title">{day.title}</span>
              <span class="dg-band-detail">{day.detail}</span>
            </article>
          ))}
        </div>
      </div>
      <div class="dg-band-foot">
        <span class="dg-band-dots" aria-hidden>
          {DAYS.map((day, index) => (
            <span key={day.title} data-on={index === page() ? "" : undefined} />
          ))}
        </span>
        <span class="dg-band-speed" aria-live="polite">
          {speed() === null
            ? "Drag past the last day"
            : `Let go at ${Math.abs(speed()!).toFixed(2)} px/ms`}
        </span>
      </div>
    </div>
  );
}

/* 6. Patch bay: drag cables from sources into channels */

type Cable = { from: string; to: string };
type BayState = { cables: Cable[]; drawing: ConnectDraft | null };

const SOURCES = ["mic", "gtr", "bass"];
const CHANNELS = ["ch1", "ch2", "ch3"];
const PORTS: Record<string, { label: string; name: string }> = {
  mic: { label: "MIC", name: "Mic" },
  gtr: { label: "GTR", name: "Guitar" },
  bass: { label: "BASS", name: "Bass" },
  ch1: { label: "CH 1", name: "Channel 1" },
  ch2: { label: "CH 2", name: "Channel 2" },
  ch3: { label: "CH 3", name: "Channel 3" },
};

function jackAt(port: string) {
  const source = SOURCES.includes(port);
  const row = (source ? SOURCES : CHANNELS).indexOf(port);
  return { x: source ? 92 : 150, y: 52 + row * 38 };
}

/** A cable hangs: both handles sit below the lower end, deeper the farther it reaches. */
function cablePath(
  from: { x: number; y: number },
  to: { x: number; y: number }
) {
  const dx = to.x - from.x;
  const sag = 12 + Math.abs(dx) * 0.12 + Math.abs(to.y - from.y) * 0.2;
  const low = Math.max(from.y, to.y) + sag;
  return `M${from.x},${from.y} C${from.x + dx * 0.3},${low} ${to.x - dx * 0.3},${low} ${to.x},${to.y}`;
}

const bay = definePrimitive({
  name: "dg-bay",
  state: (): BayState => ({
    cables: [{ from: "mic", to: "ch2" }],
    drawing: null,
  }),
  live: ["drawing"],
  api: (context) => {
    const { store } = context;
    const change = createChange(context);
    const connect = createConnect<BayState>(context, {
      slot: "jack",
      draft: "drawing",
      canConnect: (from, to) => SOURCES.includes(from) && CHANNELS.includes(to),
      point: (clientX, clientY) => {
        const box = context.element("root")!.getBoundingClientRect();
        return { x: clientX - box.left, y: clientY - box.top };
      },
      radius: () => 30,
      label: (port) => PORTS[port].name,
      message: (message, label) =>
        message.type === "connect"
          ? `${label(message.from)} into ${label(message.to)}.`
          : connectMessage(message, label),
      connect: (from, to, details) => {
        const { cables } = store.get();
        const patched = cables.some(
          (cable) => cable.from === from && cable.to === to
        );
        // Patching a pair again unplugs it; a channel takes one cable.
        const next = patched
          ? cables.filter((cable) => cable.from !== from || cable.to !== to)
          : [...cables.filter((cable) => cable.to !== to), { from, to }];
        return change("cables", next, details);
      },
    });
    return {
      connect,
      sourceKeydown(event: KeyboardEvent, source: string) {
        if (connect.keydown(event)) {
          return;
        }
        if (event.key !== "Enter" && event.key !== " ") {
          return;
        }
        event.preventDefault();
        connect.start(source);
      },
    };
  },
  slots: (slot) => ({
    root: slot({
      state: (state) => ({ cables: state.cables }),
      attrs: () => ({ role: "group", "aria-label": "Patch bay" }),
    }),
    source: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, { key }) => {
        const into = state.cables
          .filter((cable) => cable.from === key)
          .map((cable) => PORTS[cable.to].name);
        return {
          type: "button",
          "aria-label": PORTS[key].name,
          "aria-description": `${into.length ? `Into ${into.join(", ")}. ` : ""}Press Enter to patch.`,
          "data-source": key,
        };
      },
      on: { keydown: (event, { api, key }) => api.sourceKeydown(event, key) },
    }),
    jack: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (_state, { key }) => {
        const { x, y } = jackAt(key);
        return {
          "aria-hidden": "true",
          style: css({ left: `${x}px`, top: `${y}px`, "touch-action": "none" }),
        };
      },
      live: live((state, { api, key }) => ({
        "data-connect": api.connect.role(state, key),
      })),
      on: {
        pointerdown: (event, { el, api, key }) =>
          api.connect.pointerdown(event, key, el!),
      },
    }),
    draft: slot({
      live: live((state) => {
        const draft = state.drawing;
        if (!draft) {
          return { d: "", "data-source": undefined };
        }
        return {
          d: cablePath(jackAt(draft.from), draft.to ? jackAt(draft.to) : draft),
          "data-source": draft.from,
        };
      }),
    }),
    tip: slot({
      live: live((state) => {
        const draft = state.drawing;
        if (!draft) {
          return { transform: "translate(-40 -40)", "data-source": undefined };
        }
        const at = draft.to ? jackAt(draft.to) : draft;
        return {
          transform: `translate(${at.x} ${at.y})`,
          "data-source": draft.from,
        };
      }),
    }),
  }),
});

const BayParts = createParts(bay, {
  root: "div",
  source: "button",
  jack: "span",
  draft: "path",
  tip: "g",
});

function plug(at: { x: number; y: number }, source: string) {
  return (
    <g
      class="dg-plug"
      data-source={source}
      transform={`translate(${at.x} ${at.y})`}
    >
      <circle r={7} />
      <circle r={3.2} class="dg-plug-core" />
    </g>
  );
}

function PatchDemo() {
  const handle = usePrimitive(bay, () => ({}));
  const rootProps = handle.slot("root", undefined, { class: "dg-bay" });
  const draftProps = handle.slot("draft", undefined, {
    class: "dg-cable dg-cable-draft",
  });
  const tipProps = handle.slot("tip", undefined, {
    class: "dg-plug dg-plug-tip",
  });
  const { cables } = handle.state;
  return providePrimitive(handle, () => (
    <div {...rootProps}>
      <span class="dg-bay-screw" data-at="tl" aria-hidden />
      <span class="dg-bay-screw" data-at="tr" aria-hidden />
      <span class="dg-bay-screw" data-at="bl" aria-hidden />
      <span class="dg-bay-screw" data-at="br" aria-hidden />
      <p class="dg-bay-rail" aria-hidden>
        <span>SOURCE</span>
        <span>CHANNEL</span>
      </p>
      {SOURCES.map((source, index) => (
        <BayParts.Source
          key={source}
          value={source}
          class="dg-bay-source"
          style={{ top: `${40 + index * 38}px` }}
        >
          <span class="dg-bay-swatch" aria-hidden />
          {PORTS[source].label}
        </BayParts.Source>
      ))}
      {CHANNELS.map((channel, index) => {
        const on = cables.find((cable) => cable.to === channel);
        return (
          <span
            key={channel}
            class="dg-bay-channel"
            style={{ top: `${40 + index * 38}px` }}
            data-on={on ? "" : undefined}
          >
            {PORTS[channel].label}
            <span class="dg-bay-led" aria-hidden />
          </span>
        );
      })}
      {[...SOURCES, ...CHANNELS].map((port) => (
        <BayParts.Jack key={`jack-${port}`} value={port} class="dg-bay-jack" />
      ))}
      <svg class="dg-bay-cables" aria-hidden>
        {cables.map((cable) => (
          <g
            key={`${cable.from}-${cable.to}`}
            class="dg-cable"
            data-source={cable.from}
          >
            <path d={cablePath(jackAt(cable.from), jackAt(cable.to))} />
            <path
              class="dg-cable-shine"
              d={cablePath(jackAt(cable.from), jackAt(cable.to))}
            />
          </g>
        ))}
        {cables.map((cable) => (
          <g key={`plugs-${cable.from}-${cable.to}`}>
            {plug(jackAt(cable.from), cable.from)}
            {plug(jackAt(cable.to), cable.from)}
          </g>
        ))}
        <path {...draftProps} />
        <g {...tipProps}>
          <circle r={7} />
          <circle r={3.2} class="dg-plug-core" />
        </g>
      </svg>
    </div>
  ));
}

/* 7. Lasso: draw a rectangle across photos; locked ones stay out */

type PhotosState = { selected: string[]; lasso: LassoDraft | null };

const PHOTOS = ["Dunes", "Fjord", "Lagoon", "Glacier", "Mesa", "Aurora"];
const LOCKED = ["Lagoon", "Mesa"];

const photos = definePrimitive({
  name: "dg-photos",
  state: (): PhotosState => ({ selected: ["Fjord"], lasso: null }),
  live: ["lasso"],
  api: (context) => {
    const change = createChange(context);
    return {
      lasso: createLasso<PhotosState>(context, {
        slot: "photo",
        draft: "lasso",
        selected: () => context.store.get().selected,
        set: (keys, details) => change("selected", keys, details),
        selectable: (key) => !LOCKED.includes(key),
        message: (count) =>
          `${count} ${count === 1 ? "photo" : "photos"} selected`,
      }),
      clear: () => context.store.set({ selected: [] }),
    };
  },
  slots: (slot) => ({
    root: slot({
      state: (state) => ({ count: state.selected.length }),
      attrs: () => ({
        role: "group",
        "aria-label": "Photos",
        style: "touch-action:none",
      }),
      on: {
        pointerdown: (event, { el, api }) =>
          event.target === el && api.lasso.pointerdown(event, el!),
      },
    }),
    photo: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, { key }) => {
        const selected = state.selected.includes(key);
        return {
          role: "img",
          "aria-label": `${key}${LOCKED.includes(key) ? ", locked" : ""}${selected ? ", selected" : ""}`,
          "data-selected": selected ? "" : undefined,
          "data-locked": LOCKED.includes(key) ? "" : undefined,
          "data-photo": key.toLowerCase(),
        };
      },
      live: live((state, { key, api }) => ({
        "data-lassoed": api.lasso.touches(state, key) ? "" : undefined,
      })),
    }),
    rect: slot({
      attrs: () => ({ "aria-hidden": "true" }),
      live: live((state, { api }) => ({ style: api.lasso.style(state) })),
    }),
    clear: slot({
      attrs: (state) => ({
        type: "button",
        "data-shown": state.selected.length ? "" : undefined,
      }),
      press: ({ api }) => api.clear(),
    }),
  }),
});

const PhotoParts = createParts(photos, {
  root: "div",
  photo: "div",
  rect: "div",
  clear: "button",
});

function LassoDemo() {
  return (
    <PhotoParts.Root class="dg-photos">
      {({ count }) => (
        <>
          <p class="dg-photos-head">
            <span aria-live="polite">
              {count
                ? `${count} ${count === 1 ? "photo" : "photos"} selected`
                : "Drag across the photos"}
            </span>
            <PhotoParts.Clear class="dg-photos-clear">Clear</PhotoParts.Clear>
          </p>
          {PHOTOS.map((name) => (
            <PhotoParts.Photo key={name} value={name} class="dg-photo">
              <span class="dg-photo-name">{name}</span>
              <span class="dg-photo-badge" aria-hidden>
                {LOCKED.includes(name) ? (
                  <LockSimpleIcon size={14} weight="fill" />
                ) : (
                  <CheckIcon size={14} weight="bold" />
                )}
              </span>
            </PhotoParts.Photo>
          ))}
          <PhotoParts.Rect class="dg-lasso" />
        </>
      )}
    </PhotoParts.Root>
  );
}

/* 8. Desktop windows: resize from any edge or corner, move by the title bar */

type DesktopState = {
  windows: Record<string, ResizeBox>;
  draft: ResizeDraft | null;
  stack: string[];
  active: string;
  area: { w: number; h: number };
};

const WINDOWS: Record<string, { title: string; locked?: boolean }> = {
  reminders: { title: "Reminders" },
  console: { title: "Console" },
  timer: { title: "Timer", locked: true },
};

const EDGES: Exclude<ResizeHandle, "move" | "se">[] = [
  "n",
  "e",
  "s",
  "w",
  "ne",
  "nw",
  "sw",
];

const desktop = definePrimitive({
  name: "dg-desktop",
  state: (): DesktopState => ({
    windows: {
      reminders: { x: 8, y: 8, width: 122, height: 82 },
      console: { x: 108, y: 60, width: 134, height: 80 },
      timer: { x: 142, y: 8, width: 100, height: 46 },
    },
    draft: null,
    stack: ["timer", "reminders", "console"],
    active: "console",
    area: { w: 250, h: 150 },
  }),
  api: (context) => {
    const { store } = context;
    const change = createChange(context);
    const resize = createResize<DesktopState>(context, {
      boxes: (state) => state.windows,
      draft: "draft",
      set: (value, details) => change("windows", value, details),
      min: () => ({ width: 96, height: 56 }),
      bounds: () => {
        const { area } = store.get();
        return { left: 0, top: 0, right: area.w, bottom: area.h };
      },
      step: () => 8,
      disabled: (key) => !!WINDOWS[key].locked,
      label: (key) => WINDOWS[key].title,
      message: ({ label, handle, box }) =>
        handle === "move"
          ? `${label} moved.`
          : `${label} is ${Math.round(box.width)} by ${Math.round(box.height)}.`,
    });
    return {
      resize,
      raise(key: string) {
        const { stack } = store.get();
        store.set({
          active: key,
          stack:
            stack[stack.length - 1] === key
              ? stack
              : [...stack.filter((k) => k !== key), key],
        });
      },
    };
  },
  slots: (slot) => ({
    root: slot({
      state: (state, { api }) => {
        const box = api.resize.box(state, state.active);
        return {
          active: state.active,
          w: Math.round(box.width),
          h: Math.round(box.height),
        };
      },
      attrs: () => ({ role: "group", "aria-label": "Desktop" }),
    }),
    area: slot({
      bind: (el, part) => {
        const write = () =>
          el.clientWidth &&
          part.store.set({ area: { w: el.clientWidth, h: el.clientHeight } });
        const observer = new ResizeObserver(write);
        observer.observe(el);
        write();
        return () => observer.disconnect();
      },
    }),
    window: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, { api, key }) => ({
        role: "group",
        "aria-label": WINDOWS[key].title,
        "aria-disabled": WINDOWS[key].locked ? "true" : undefined,
        "data-resizing": api.resize.dragging(state, key),
        "data-front":
          state.stack[state.stack.length - 1] === key ? "" : undefined,
        style: [
          api.resize.boxStyle(state, key),
          api.resize.style(state, key),
          `z-index:${state.stack.indexOf(key) + 1}`,
        ]
          .filter(Boolean)
          .join(";"),
      }),
      on: { pointerdown: (_event, { api, key }) => api.raise(key) },
    }),
    titlebar: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (_state, { key }) =>
        WINDOWS[key].locked
          ? {}
          : {
              tabindex: "0",
              role: "button",
              "aria-label": `Move ${WINDOWS[key].title}`,
              "aria-keyshortcuts": "ArrowLeft ArrowRight ArrowUp ArrowDown",
              style: "touch-action:none",
            },
      on: {
        pointerdown: (event, { el, api, key }) =>
          api.resize.pointerdown(event, key, "move", el!),
        keydown: (event, { api, key }) =>
          void api.resize.keydown(event, key, "move"),
        focus: (_event, { api, key }) => api.raise(key),
      },
    }),
    edge: slot<{ id: string; box: string; handle: string }>({
      props: { id: "string", box: "string", handle: "string" },
      attrs: (_state, { api, props }) => ({
        ...api.resize.handleAttrs(props.handle as ResizeHandle),
        "aria-hidden": "true",
      }),
      on: {
        pointerdown: (event, { el, api, props }) =>
          api.resize.pointerdown(
            event,
            props.box,
            props.handle as ResizeHandle,
            el!
          ),
      },
    }),
    grip: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (_state, { api, key }) => ({
        ...api.resize.handleAttrs("se"),
        type: "button",
        "aria-label": `Resize ${WINDOWS[key].title}`,
      }),
      on: {
        pointerdown: (event, { el, api, key }) =>
          api.resize.pointerdown(event, key, "se", el!),
        keydown: (event, { api, key }) =>
          void api.resize.keydown(event, key, "se"),
        focus: (_event, { api, key }) => api.raise(key),
      },
    }),
  }),
});

const DesktopParts = createParts(desktop, {
  root: "div",
  area: "div",
  window: "div",
  titlebar: "div",
  edge: "span",
  grip: "button",
});

function WindowBody({ id }: { id: string }) {
  if (id === "reminders") {
    return (
      <ul class="dg-win-todo">
        <li data-done="">Renew passport</li>
        <li>Call the vet</li>
      </ul>
    );
  }
  if (id === "console") {
    return (
      <p class="dg-win-shell">
        <span>$ npm run build</span>
        <span class="dg-win-ok">built in 1.84s</span>
      </p>
    );
  }
  return <p class="dg-win-timer">24:59</p>;
}

function WindowsDemo() {
  return (
    <DesktopParts.Root class="dg-desk">
      {({ active, w, h }) => (
        <>
          <p class="dg-desk-menu">
            <strong>{WINDOWS[active].title}</strong>
            <span>
              {w} × {h}
            </span>
          </p>
          <DesktopParts.Area class="dg-desk-area">
            {Object.entries(WINDOWS).map(([id, win]) => (
              <DesktopParts.Window key={id} value={id} class="dg-win">
                <DesktopParts.Titlebar value={id} class="dg-win-title">
                  <span class="dg-win-lights" aria-hidden>
                    <span />
                    <span />
                    <span />
                  </span>
                  <span class="dg-win-name">{win.title}</span>
                  {win.locked ? (
                    <LockSimpleIcon
                      size={14}
                      weight="fill"
                      aria-label="Locked"
                    />
                  ) : null}
                </DesktopParts.Titlebar>
                <WindowBody id={id} />
                {!win.locked ? (
                  <>
                    {EDGES.map((handle) => (
                      <DesktopParts.Edge
                        key={handle}
                        id={`${id}-${handle}`}
                        box={id}
                        handle={handle}
                        class="dg-win-edge"
                        data-at={handle}
                      />
                    ))}
                    <DesktopParts.Grip value={id} class="dg-win-grip" />
                  </>
                ) : null}
              </DesktopParts.Window>
            ))}
          </DesktopParts.Area>
        </>
      )}
    </DesktopParts.Root>
  );
}

export const tiles: Tile[] = [
  {
    id: "drag-sidebar",
    title: "Fold the sidebar.",
    blurb: "Drag below its minimum and it eases shut.",
    size: "large",
    Demo: SidebarDemo,
  },
  {
    id: "drag-toasts",
    title: "Swipe a toast away.",
    blurb: "Past a third, letting go dismisses it.",
    size: "tall",
    tone: "sky",
    Demo: ToastsDemo,
  },
  {
    id: "drag-tabs",
    title: "Reorder the tabs.",
    blurb: "Each slot snaps the tab in as it nears.",
    size: "wide",
    tone: "paper",
    Demo: TabsDemo,
  },
  {
    id: "drag-timeline",
    title: "Scrub to the chorus.",
    blurb: "The playhead snaps to each section.",
    size: "wide",
    tone: "ink",
    Demo: TimelineDemo,
  },
  {
    id: "drag-band",
    title: "Pull past the end.",
    blurb: "It resists, then springs home.",
    tone: "signal",
    Demo: BandDemo,
  },
  {
    id: "drag-patch",
    title: "Patch a cable.",
    blurb: "Drag from a source into a channel.",
    tone: "paper",
    Demo: PatchDemo,
  },
  {
    id: "drag-lasso",
    title: "Lasso a few photos.",
    blurb: "Locked ones stay out; Shift adds more.",
    Demo: LassoDemo,
  },
  {
    id: "drag-windows",
    title: "Resize the windows.",
    blurb: "Grab any edge or corner.",
    tone: "sage",
    Demo: WindowsDemo,
  },
];
