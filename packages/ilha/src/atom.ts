import * as Effect from "effect/Effect";
import * as Equal from "effect/Equal";
import * as Option from "effect/Option";
import type * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import type { AtomRegistry } from "effect/reactivity/AtomRegistry";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";

import { ilhaError, ilhaWarn } from "./diagnostics.ts";
import type { FiberLocal } from "./runtime.ts";
import { getActiveFiber, getFiber, withFiber } from "./runtime.ts";
import { hasBrand, isFunction, toError } from "./shared.ts";
import type {
  AtomHandle,
  AtomLazyOptions,
  AtomOptions,
  Instruction,
  PropBag,
  PropValue,
} from "./types.ts";

/** Wrap an effect as a `yield*`-able, awaitable instruction bound to the active fiber. */
export const instr = <A, E = never>(
  effect: Effect.Effect<A, E, AtomRegistry>
): Instruction<A, E> => {
  const fiber = getFiber();

  const out = {
    $$ilhaOp: 1,
    effect,
    *[Symbol.iterator](): Iterator<Instruction<A, E>, A, A> {
      // SAFETY: `out` is the finished Instruction; interpret resumes the
      // generator with the effect's success value.
      return yield out as Instruction<A, E>;
    },
  };

  // oxlint-disable-next-line unicorn/no-thenable -- Instruction implements PromiseLike for await
  Object.defineProperty(out, "then", {
    value: async <R1 = A, R2 = never>(
      onOk?: (value: A) => R1 | PromiseLike<R1>,
      onErr?: <F>(failure: F) => R2 | PromiseLike<R2>
    ): Promise<R1 | R2> => {
      const { promise, resolve, reject } = Promise.withResolvers<A>();
      fiber.run(effect, resolve, reject);
      let value: A;

      try {
        value = await promise;
      } catch (error) {
        if (onErr) {
          return onErr(error);
        }

        throw error;
      }

      // SAFETY: without `onOk`, R1 defaults to A and resolves to the value.
      return onOk ? onOk(value) : (value as never);
    },
  });

  // SAFETY: the iterator and `then` complete the Instruction surface.
  return out as Instruction<A, E>;
};

export const isInstruction = <T>(x: T): x is T & Instruction<unknown> =>
  hasBrand(x, "$$ilhaOp");

export const isAtomHandle = <T>(x: T): x is T & AtomHandle<unknown> =>
  hasBrand(x, "$$atom");

let tracking = true;

/** Read atoms inside `fn` without subscribing the active render. Sync only. */
export const untrack = <A>(fn: () => A): A => {
  const prev = tracking;
  tracking = false;

  try {
    return fn();
  } finally {
    tracking = prev;
  }
};

/** Reset per-render slot cursors; warn when the primitive count drifts. */
export const beginPrimitiveFrame = (fiber: FiberLocal): void => {
  const used = fiber.primitiveI ?? 0;
  const slots = fiber.primitives?.length ?? 0;

  if (used > 0 && used !== slots) {
    ilhaWarn("ILHA002", `${slots} → ${used}`);
  }

  fiber.primitiveI = 0;
  fiber.watchI = 0;
};

/**
 * Run a render with atom reads tracked into `deps`. An async render keeps its
 * frame open until it settles, so reads after `await` still subscribe.
 */
export const withTrackGetRun = <A>(
  fiber: FiberLocal,
  fn: () => A | Promise<A>,
  onOk: (result: { value: A; deps: Set<Atom.Atom<unknown>> }) => void,
  onErr: (failure: Error) => void
): void => {
  const deps = new Set<Atom.Atom<unknown>>();

  // A suspended render still holds its own handles. Detach their read
  // scope on supersession, but reuse the underlying state slots.
  if (fiber.readScope?.deps) {
    fiber.readScope.deps = undefined;
    fiber.readScope = undefined;
    fiber.primitiveHandles = undefined;
  }

  fiber.readScope ??= {};
  const scope = fiber.readScope;
  scope.deps = deps;

  const done = (value: A): void => {
    scope.deps = undefined;
    onOk({ deps, value });
  };

  const failed = <F>(failure: F): void => {
    scope.deps = undefined;
    onErr(toError(failure));
  };

  const previous = tracking;
  tracking = true;

  try {
    const result = withFiber(fiber, fn);
    tracking = previous;

    if (result instanceof Promise) {
      // Reads in post-await continuations still land in `deps`: the frame
      // stays open until the render settles. Callers decide what stale or
      // closed fibers should do (and still release their pending work).
      const settle = async (): Promise<void> => {
        try {
          done(await result);
        } catch (error) {
          failed(error);
        }
      };

      void settle();

      return;
    }

    done(result);
  } catch (error) {
    tracking = previous;
    failed(error);
  }
};

const sameDepSet = (
  prev: Set<Atom.Atom<unknown>> | undefined,
  next: Set<Atom.Atom<unknown>>
): boolean => {
  if (!prev || prev.size !== next.size) {
    return false;
  }

  for (const dep of next) {
    if (!prev.has(dep)) {
      return false;
    }
  }

  return true;
};

/** Rerun `run` once per microtask when any of `deps` changes. */
export const updateRenderDeps = (
  fiber: FiberLocal,
  deps: Set<Atom.Atom<unknown>>,
  run: () => void
): void => {
  fiber.renderCallback = run;

  if (fiber.renderSub && sameDepSet(fiber.renderDeps, deps)) {
    return;
  }

  fiber.renderSub?.();
  fiber.renderSub = undefined;
  fiber.renderDeps = deps;

  if (deps.size === 0) {
    return;
  }

  let scheduled = false;
  let scheduledGen: number | undefined;

  const schedule = (): void => {
    const gen = fiber.renderGen;

    // Queue one callback per render generation. A parent rerender between a
    // change and its microtask bumps renderGen; a later change must queue its
    // own microtask instead of being swallowed by the stale one.
    if (scheduled && scheduledGen === gen) {
      return;
    }

    scheduled = true;
    scheduledGen = gen;
    fiber.runtime.later(() => {
      if (scheduled && scheduledGen === gen) {
        scheduled = false;
        scheduledGen = undefined;
      }

      // A render that started after the change already read the new value,
      // for example the parent rerunning this component with new props.
      if (fiber.renderGen === gen) {
        fiber.renderCallback?.();
      }
    });
  };

  const unsubs = [...deps].map((dep) =>
    fiber.registry.subscribe(dep, schedule)
  );

  fiber.renderSub = () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
};

// A prop can outlive the parent's render. Give each receiving scope its own
// callable, but keep the original writes, registry checks and underlying atom.
const scopedHandle = (
  fiber: FiberLocal,
  handle: AtomHandle<unknown>
): AtomHandle<unknown> => {
  // Called inside withTrackGetRun, after superseded scopes have been detached.
  const scope = fiber.readScope;

  if (!scope) {
    return handle;
  }

  scope.passed ??= new WeakMap();
  const cached = scope.passed.get(handle);

  if (cached) {
    return cached;
  }

  const bound = Object.assign(() => {
    if (!tracking || getActiveFiber()) {
      return handle();
    }

    scope.deps?.add(handle.atom);

    // A forwarded handle must not also subscribe its creator or intermediaries.
    return untrack(handle);
  }, handle);

  scope.passed.set(handle, bound);

  return bound;
};

/** Keep raw props for keyed comparisons; bind only the handles the child receives. */
export const scopeAtomProps = (fiber: FiberLocal, props: PropBag): PropBag => {
  let bound: Record<string, PropValue> | undefined;

  for (const key in props) {
    if (!Object.hasOwn(props, key)) {
      continue;
    }

    const value = props[key];

    if (isFunction(value) && isAtomHandle(value)) {
      bound ??= { ...props };
      bound[key] = scopedHandle(fiber, value);
    }
  }

  const { children } = props;

  if (Array.isArray(children)) {
    let copy: PropValue[] | undefined;

    for (let i = 0; i < children.length; i += 1) {
      const child: PropValue = children[i];

      if (isFunction(child) && isAtomHandle(child)) {
        copy ??= [...children];
        copy[i] = scopedHandle(fiber, child);
      }
    }

    if (copy) {
      bound ??= { ...props };
      bound.children = copy;
    }
  }

  return bound ?? props;
};

/** Callable handle over `atom` that reads through the active render's tracking. */
export const wrapHandle = <A, W = A>(
  atom: Atom.Writable<A, W> | Atom.Atom<A>,
  fiber: FiberLocal
): AtomHandle<A, W> => {
  const { registry, readScope } = fiber;

  const guard = (): FiberLocal | undefined => {
    const active = getActiveFiber();

    if (active && active.registry !== registry) {
      throw ilhaError("ILHA003");
    }

    return active;
  };

  return Object.assign(
    () => {
      const active = guard();

      if (tracking) {
        // Synchronous reads belong to the active render. After await use
        // the captured scope; passed handles bind the receiving scope above.
        const scope = active ? active.readScope : readScope;
        scope?.deps?.add(atom);
      }

      return registry.get(atom);
    },
    {
      $$atom: 1 as const,
      atom,
      set: (next: W) => {
        guard();

        if (Atom.isWritable(atom)) {
          registry.set(atom, next);
        }
      },
      update: (f: (current: A) => W) => {
        guard();

        if (Atom.isWritable(atom)) {
          registry.update(atom, f);
        }
      },
    }
  );
};

/**
 * Claim the fiber's next primitive slot. A fresh slot is built by `make`,
 * seeded from the hydration snapshot when `snapshotted`; SSR records its
 * value so hydration can restore it in the same order. `schema` encodes the
 * recorded value and decodes the seed; an undecodable seed falls back to
 * the initial value.
 */
const useSlot = <A>(
  snapshotted: boolean,
  make: (fiber: FiberLocal, hydrated: A | undefined) => Atom.Atom<A>,
  schema?: Schema.ConstraintCodec<A, unknown> | undefined
): AtomHandle<A> => {
  const fiber = getFiber();
  const { runtime } = fiber;
  const i = fiber.primitiveI ?? 0;
  fiber.primitiveI = i + 1;
  fiber.primitives ??= [];
  fiber.primitiveHandles ??= [];
  // SAFETY: slots are per-fiber and ordered, so the stored atom and handle
  // were created by the same primitive call site with the same A.
  const cached = fiber.primitiveHandles[i] as AtomHandle<A> | undefined;

  if (cached !== undefined) {
    return cached;
  }

  // SAFETY: slots are per-fiber and ordered, so the stored atom was created
  // by the same primitive call site with the same A.
  let a = fiber.primitives[i] as Atom.Atom<A> | undefined;

  if (!a) {
    // The JSON codec is built once per slot creation, not per render.
    const codec =
      snapshotted && schema ? Schema.toCodecJson(schema) : undefined;

    let hydrated: A | undefined;

    if (snapshotted && runtime.hydrateValues) {
      const seed = runtime.hydrateValues[runtime.hydrateI];
      runtime.hydrateI += 1;

      if (codec === undefined) {
        // SAFETY: snapshots are recorded in primitive declaration order by
        // SSR; without a schema the seed is the raw value SSR recorded.
        hydrated = seed as A | undefined;
      } else if (seed !== undefined) {
        hydrated = Option.getOrUndefined(
          Schema.decodeUnknownOption(codec)(seed)
        );
      }
    }

    a = make(fiber, hydrated);
    fiber.primitives[i] = a;

    if (snapshotted && runtime.ssr) {
      const value = fiber.registry.get(a);
      runtime.ssrValues.push(codec ? Schema.encodeSync(codec)(value) : value);
    }
  }

  const handle = wrapHandle(a, fiber);
  fiber.primitiveHandles[i] = handle;

  return handle;
};

/**
 * Keep a component's own state atom in the registry while its fiber lives.
 * The registry drops an atom nothing subscribes to, so state a handler
 * writes and the view never reads would otherwise reset between events.
 */
const holdState = <A>(fiber: FiberLocal, atom: Atom.Atom<A>): Atom.Atom<A> => {
  if (!fiber.runtime.ssr) {
    fiber.primitiveHolds ??= [];
    fiber.primitiveHolds.push(fiber.registry.mount(atom));
  }

  return atom;
};

type AtomInit<A> =
  | A
  | Atom.Atom<A>
  | Effect.Effect<A, unknown, AtomRegistry>
  | Stream.Stream<A, unknown, AtomRegistry>;

export interface AtomFn {
  /** An effect or stream runs once; the handle holds its `AsyncResult`. */
  <A, E>(
    init: Effect.Effect<A, E, AtomRegistry> | Stream.Stream<A, E, AtomRegistry>,
    options?: AtomOptions<AsyncResult.AsyncResult<A, E>>
  ): AtomHandle<AsyncResult.AsyncResult<A, E>>;
  /**
   * A writable Effect atom (`Atom.fn`, `Atom.make`, …). `.set` and `.update`
   * take the atom's write type — the `Atom.fn` argument — not the read type.
   */
  <R, W>(init: Atom.Writable<R, W>, options?: AtomOptions<R>): AtomHandle<R, W>;
  /**
   * An existing Effect atom, or a plain value. Store a function with
   * `atom.lazy(() => fn, { snapshot: false })`; the `ilha/oxlint` rule
   * `function-in-atom` flags `atom(fn)`.
   */
  <A>(init: Atom.Atom<A> | A, options?: AtomOptions<A>): AtomHandle<A>;
  lazy: <A>(init: () => A, options?: AtomLazyOptions<A>) => AtomHandle<A>;
}

// SAFETY: the overloads in AtomFn describe the runtime shapes below; an
// effect/stream slot holds the AsyncResult that Atom.make produces.
export const atom = Object.assign(
  <A>(init: AtomInit<A>, options?: AtomOptions<A>): AtomHandle<A> => {
    // Only plain-value slots occupy a snapshot entry, on SSR and hydration alike.
    const plain =
      !Atom.isAtom(init) && !Effect.isEffect(init) && !Stream.isStream(init);

    return useSlot<A>(
      plain && options?.snapshot !== false,
      (fiber, seed) => {
        if (Atom.isAtom(init)) {
          return init;
        }

        if (!plain) {
          // SAFETY: an effect/stream atom holds AsyncResult<A>; AtomFn types
          // the handle accordingly, and the painter unwraps it.
          return Atom.make(init as Effect.Effect<A>) as Atom.Atom<A>;
        }

        // SAFETY: the remaining union member is the plain seed value A.
        const made = Atom.make(seed === undefined ? (init as A) : seed);
        const eq = options?.equals;

        return holdState(
          fiber,
          eq
            ? Atom.withEquality(made, eq === "structural" ? Equal.equals : eq)
            : made
        );
      },
      options?.schema
    );
  },
  {
    lazy: <A>(init: () => A, options?: AtomLazyOptions<A>): AtomHandle<A> =>
      useSlot<A>(
        options?.snapshot !== false,
        (fiber, seed) =>
          holdState(fiber, Atom.make(seed === undefined ? init() : seed)),
        options?.schema
      ),
  }
) as AtomFn;

export const { batch } = Atom;
