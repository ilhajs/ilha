import * as Effect from "effect/Effect";
import type { AtomRegistry } from "effect/reactivity/AtomRegistry";

import type { FiberLocal } from "./runtime.ts";
import { isFunction } from "./shared.ts";
import type { PropBag, PropValue } from "./types.ts";

export interface IlhaNode extends Element {
  /** Fast-path slot for `click` (avoids allocating a handler map per row). */
  __ilhaClick?: PropValue | undefined;
  /** Current handler per non-click event type; allocated only when needed. */
  __ilhaHandlers?: Record<string, PropValue | undefined> | undefined;
  /** Fiber that owns the current handlers. */
  __ilhaFiber?: FiberLocal | undefined;
  /** Non-click event types with the shared native listener attached. */
  __ilhaEvents?: Set<string> | undefined;
  /** Whether the shared native `click` listener is attached. */
  __ilhaClickBound?: boolean | undefined;
}

type HandlerResult = PropValue | Effect.Effect<unknown, unknown, AtomRegistry>;

/** `onClick` / `onclick` → `click`; non-event props → `undefined`. */
export const eventTypeFromProp = (key: string): string | undefined => {
  const len = key.length;

  if (len < 5 || key.codePointAt(0) !== 111 || key.codePointAt(1) !== 110) {
    return undefined;
  }

  const c2 = key.codePointAt(2) ?? 0;

  // Uppercase camelCase: `onClick`, `onKeyDown`, …
  if (c2 >= 65 && c2 <= 90) {
    return key.slice(2).toLowerCase();
  }

  // Lowercase native name: `onclick`, `oninput`, `ontoggle`, …
  for (let i = 2; i < len; i += 1) {
    const c = key.codePointAt(i) ?? 0;

    if (c < 97 || c > 122) {
      return undefined;
    }
  }

  return key.slice(2);
};

const invoke = (el: IlhaNode, type: string, ev: Event): void => {
  const fn = type === "click" ? el.__ilhaClick : el.__ilhaHandlers?.[type];

  if (!isFunction(fn)) {
    return;
  }

  const fiber = el.__ilhaFiber;

  if (!fiber || fiber.closed) {
    return;
  }

  // SAFETY: isFunction narrowed the prop to a callable event handler; a
  // handler may return an effect needing at most the AtomRegistry.
  const handler = fn as (event: Event) => HandlerResult;
  const out = handler(ev);

  if (Effect.isEffect(out)) {
    fiber.run(out);
  }
};

/**
 * One native callback shared by every element and event type. The dispatch
 * target supplies `currentTarget` and `type`, so handlers stay ordinary
 * native listeners: propagation order, target removal mid-dispatch, detached
 * nodes, and nested mounts behave exactly like DOM listeners without
 * per-element closures or delegation bookkeeping.
 */
const onNativeEvent = (ev: Event): void => {
  // SAFETY: listeners are only attached to Element targets.
  const el = ev.currentTarget as IlhaNode | null;

  if (el) {
    invoke(el, ev.type, ev);
  }
};

/** Attach the shared native listener once per element and event type. */
const ensureListener = (el: IlhaNode, type: string): void => {
  if (type === "click") {
    if (el.__ilhaClickBound === true) {
      return;
    }

    el.__ilhaClickBound = true;
  } else {
    let types = el.__ilhaEvents;

    if (!types) {
      types = new Set();
      el.__ilhaEvents = types;
    }

    if (types.has(type)) {
      return;
    }

    types.add(type);
  }

  el.addEventListener(type, onNativeEvent);
};

/** Set or clear a single event handler on `el` (used by the direct DOM patcher). */
export const setEventHandler = (
  el: IlhaNode,
  type: string,
  handler: PropValue | undefined,
  fiber: FiberLocal
): void => {
  if (!isFunction(handler)) {
    if (type === "click") {
      if (el.__ilhaClick !== undefined) {
        el.__ilhaClick = undefined;
      }
    } else if (el.__ilhaHandlers) {
      el.__ilhaHandlers[type] = undefined;
    }

    return;
  }

  if (type === "click") {
    el.__ilhaClick = handler;
  } else {
    let map = el.__ilhaHandlers;

    if (!map) {
      // SAFETY: null-prototype map stores event handlers by lowercase event type.
      map = Object.create(null) as Record<string, PropValue | undefined>;
      el.__ilhaHandlers = map;
    }

    map[type] = handler;
  }

  el.__ilhaFiber = fiber;
  ensureListener(el, type);
};

const hasEvents = (el: IlhaNode): boolean =>
  el.__ilhaClick !== undefined || el.__ilhaHandlers !== undefined;

const install = (
  el: IlhaNode,
  click: PropValue | undefined,
  handlers: Record<string, PropValue | undefined> | undefined,
  fiber: FiberLocal | undefined
): void => {
  el.__ilhaClick = isFunction(click) ? click : undefined;
  el.__ilhaHandlers = handlers;
  el.__ilhaFiber = fiber;

  if (!fiber) {
    return;
  }

  if (el.__ilhaClick !== undefined) {
    ensureListener(el, "click");
  }

  if (!handlers) {
    return;
  }

  for (const type in handlers) {
    if (Object.hasOwn(handlers, type) && isFunction(handlers[type])) {
      ensureListener(el, type);
    }
  }
};

export const bindEvents = (
  el: Element,
  props: PropBag,
  fiber: FiberLocal
): void => {
  let click: PropValue | undefined;
  let handlers: Record<string, PropValue | undefined> | undefined;

  for (const key in props) {
    if (!Object.hasOwn(props, key)) {
      continue;
    }

    const type = eventTypeFromProp(key);

    if (type === undefined) {
      continue;
    }

    const value = props[key];

    // String/non-function event values never bind: only callables are stored.
    if (!isFunction(value)) {
      continue;
    }

    if (type === "click") {
      if (click === undefined) {
        click = value;
      }
    } else {
      if (!handlers) {
        // SAFETY: null-prototype map stores event handlers by lowercase event type.
        handlers = Object.create(null) as Record<string, PropValue | undefined>;
      }

      if (handlers[type] === undefined) {
        handlers[type] = value;
      }
    }
  }

  // SAFETY: every DOM Element can carry IlhaNode expando handler slots.
  const node = el as IlhaNode;

  if (click !== undefined || handlers !== undefined || hasEvents(node)) {
    install(node, click, handlers, fiber);
  }
};

/**
 * The morph kept `live` in place of the freshly rendered `fresh`: hand the
 * render's handlers to the live node, so closures never go stale and handlers
 * added or removed on a later render take effect.
 */
export const adoptEvents = (live: Element, fresh: IlhaNode): void => {
  // SAFETY: every DOM Element can carry IlhaNode expando handler slots.
  const node = live as IlhaNode;

  if (hasEvents(fresh) || hasEvents(node)) {
    install(node, fresh.__ilhaClick, fresh.__ilhaHandlers, fresh.__ilhaFiber);
  }
};
