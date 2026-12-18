// A trigger and its root may mount in either order, even in separate islands.
// Keep the server fallback until the client has connected both sides.
import { atom, watch } from "ilha";
import type { JSX } from "ilha/jsx-runtime";
import { getFiber } from "ilha/renderer";

interface Connection {
  value?: unknown;
  listeners: Set<() => void>;
}

const controlled = new WeakMap<object, Connection>();

function connection(controller: () => object | undefined) {
  const target = controller();
  if (!target) {
    return;
  }

  let entry = controlled.get(target);
  if (!entry) {
    entry = { listeners: new Set() };
    controlled.set(target, entry);
  }

  return entry;
}

function notify(entry: Connection) {
  if (entry.listeners.size > 0) {
    queueMicrotask(() => {
      for (const refresh of entry.listeners) {
        refresh();
      }
    });
  }
}

/**
 * Registers a component's handle under its controller while mounted, so
 * parts outside the component can find it. Call it unconditionally with the
 * controller getter and the handle.
 * @stable
 */
function useControllerEntry(
  controller: () => object | undefined,
  value: unknown
) {
  if (getFiber().runtime.ssr) {
    return;
  }

  const binding = atom.lazy(
    () => {
      let entry: Connection | undefined;
      let previous: unknown;
      const detach = () => {
        if (entry && entry.value === previous) {
          delete entry.value;
          notify(entry);
        }
      };

      return {
        detach,
        bind(next: Connection | undefined, handle: unknown) {
          if (next !== entry) {
            detach();
            entry = next;
          }
          previous = handle;
          if (entry && entry.value !== handle) {
            entry.value = handle;
            notify(entry);
          }
        },
      };
    },
    { snapshot: false }
  )();

  binding.bind(connection(controller), value);
  watch.once(() => binding.detach);
}

/**
 * The component a part connects to: the one its controller names, from
 * anywhere on the page, or else `nearest`, the one it sits in. Returns a
 * getter like the Solid version; call it during render.
 * @stable
 */
function useControllerTarget<T>(
  controller: () => object | undefined,
  nearest: T | null
) {
  if (getFiber().runtime.ssr) {
    return () => nearest ?? undefined;
  }

  const revision = atom(0, { snapshot: false });
  const subscription = atom.lazy(
    () => {
      let entry: Connection | undefined;
      const listener = {
        refresh() {
          revision.update((count) => count + 1);
        },
        detach() {
          entry?.listeners.delete(listener.refresh);
        },
        bind(next: Connection | undefined) {
          if (next !== entry) {
            listener.detach();
            entry = next;
            entry?.listeners.add(listener.refresh);
          }
        },
      };

      return listener;
    },
    { snapshot: false }
  )();

  const entry = connection(controller);
  subscription.bind(entry);
  watch.once(() => subscription.detach);
  revision();

  return () => (entry?.value as T | undefined) ?? nearest ?? undefined;
}

/**
 * Renders the target a part connects to, or the fallback while there's none.
 * @stable
 */
function withTarget<T>(
  target: () => T | undefined,
  render: (current: T) => JSX.Element,
  fallback: () => JSX.Element
) {
  const current = target();

  return current === undefined ? fallback() : render(current);
}

export { useControllerEntry, useControllerTarget, withTarget };
