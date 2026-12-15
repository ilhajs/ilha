// @jsxImportSource ../src
import { expect, test } from "bun:test";
import { setImmediate as nextTask } from "node:timers/promises";

import * as Atom from "effect/reactivity/Atom";

import { updateRenderDeps } from "../src/atom.ts";
import { ErrorBoundary, atom, h, mount } from "../src/index.ts";
import type { AtomHandle } from "../src/index.ts";
import { closeFiber, makeFiber, makeRuntime } from "../src/runtime.ts";

const shell = (): HTMLElement => {
  const el = document.createElement("div");
  document.body.append(el);

  return el;
};

const until = async (predicate: () => boolean): Promise<void> => {
  // All pending work in these synchronous updates and explicitly settled
  // promises drains before the next task.
  await nextTask();
  expect(predicate()).toBe(true);
};

test("branch changes subscribe to the new atoms and drop the old ones", async () => {
  let renders = 0;
  let setMode: ((mode: number) => void) | undefined;
  let setA: ((value: string) => void) | undefined;
  let setB: ((value: string) => void) | undefined;

  const App = () => {
    renders += 1;
    const mode = atom(0);
    const a = atom("a");
    const b = atom("b");
    setMode = (next) => mode.set(next);
    setA = (value) => a.set(value);
    setB = (value) => b.set(value);
    let current = "none";

    if (mode() === 0) {
      current = a();
    } else if (mode() === 1) {
      current = b();
    }

    return (
      <p class="branch">
        {mode()}:{current}
      </p>
    );
  };

  const el = shell();
  const unmount = mount(el, App);
  await until(() => el.textContent === "0:a");
  const initial = renders;

  setMode?.(1);
  await until(() => el.textContent === "1:b");
  expect(renders).toBe(initial + 1);

  setA?.("a2");
  await nextTask();
  expect(el.textContent).toBe("1:b");
  expect(renders).toBe(initial + 1);

  setB?.("b2");
  await until(() => el.textContent === "1:b2");
  expect(renders).toBe(initial + 2);

  setMode?.(2);
  await until(() => el.textContent === "2:none");
  expect(renders).toBe(initial + 3);

  setA?.("a3");
  setB?.("b3");
  await nextTask();
  expect(renders).toBe(initial + 3);

  unmount();
  el.remove();
});

test("a branch that stops reading any atom drops its render subscription", async () => {
  let childRenders = 0;
  let setShow: ((show: boolean) => void) | undefined;
  let setN: ((value: number) => void) | undefined;

  const Child = ({ show }: { show?: unknown }) => {
    childRenders += 1;
    const n = atom(0);
    setN = (value) => n.set(value);

    return <p class="opt">{show ? n() : "hidden"}</p>;
  };

  const App = () => {
    const show = atom(true);
    setShow = (value) => show.set(value);

    return <Child show={show()} />;
  };

  const el = shell();
  const unmount = mount(el, App);
  await until(() => el.textContent === "0");
  const mountedRenders = childRenders;

  setShow?.(false);
  await until(() => el.textContent === "hidden");
  const hiddenRenders = childRenders;

  setN?.(1);
  await nextTask();
  expect(el.textContent).toBe("hidden");
  expect(childRenders).toBe(hiddenRenders);

  setShow?.(true);
  await until(() => el.textContent === "1");
  expect(childRenders).toBe(hiddenRenders + 1);
  expect(mountedRenders).toBe(1);

  unmount();
  el.remove();
});

test("a dependency change after a newer render still queues its own rerender", async () => {
  const runtime = makeRuntime();
  const fiber = makeFiber(runtime, document.createElement("div"), () => {});
  // SAFETY: a plain-value Atom.make holds writable state.
  const dep = Atom.make(0) as Atom.Writable<number, number>;
  const deps = new Set<Atom.Atom<unknown>>([dep]);
  const release = runtime.registry.mount(dep);
  let renders = 0;

  const run = (): void => {
    renders += 1;
  };

  fiber.renderGen = 1;
  updateRenderDeps(fiber, deps, run);
  runtime.registry.set(dep, 1);
  // A parent rerun reads the new value at gen 2 before the queued microtask.
  fiber.renderGen = 2;
  updateRenderDeps(fiber, deps, run);
  runtime.registry.set(dep, 2);
  await Promise.resolve();
  await Promise.resolve();
  expect(renders).toBe(1);

  release();
  closeFiber(fiber);
  runtime.close();
});

test("an async render superseded by newer props is ignored on settle", async () => {
  interface Gate {
    promise: Promise<boolean>;
    reject: (reason: Error) => void;
    resolve: (value: boolean) => void;
  }

  const gates: Gate[] = [];
  const errors: Error[] = [];
  let bump: (() => void) | undefined;

  const AsyncChild = async ({ label }: { label?: unknown }) => {
    const gate = Promise.withResolvers<boolean>();
    gates.push(gate);
    await gate.promise;

    return <p class="late">{String(label)}</p>;
  };

  const App = () => {
    const tick = atom(0);
    bump = () => tick.update((n) => n + 1);

    return (
      <div>
        <AsyncChild label={`L${tick()}`} />
      </div>
    );
  };

  const el = shell();

  const unmount = mount(el, App, {
    onError: (error) => errors.push(error),
  });

  await until(() => gates.length === 1);

  bump?.();
  await until(() => gates.length === 2);
  bump?.();
  await until(() => gates.length === 3);

  gates[2]?.resolve(true);
  await until(() => el.textContent === "L2");

  gates[1]?.reject(new Error("stale"));
  gates[0]?.resolve(true);
  await nextTask();
  expect(el.textContent).toBe("L2");
  expect(errors).toEqual([]);

  unmount();
  el.remove();
});

test("only the async child reading a passed handle after await subscribes", async () => {
  let parents = 0;
  let readers = 0;
  let siblings = 0;
  let set: ((value: number) => void) | undefined;

  const Child = async ({ count }: { count: AtomHandle<number> }) => {
    readers += 1;
    await Promise.resolve();

    return (
      <button type="button" onclick={() => count.update((n) => n + 1)}>
        {count()}
      </button>
    );
  };

  const Sibling = async ({ count }: { count: AtomHandle<number> }) => {
    siblings += 1;
    await Promise.resolve();

    return (
      <button type="button" onclick={() => count.set(0)}>
        reset
      </button>
    );
  };

  const el = shell();

  const unmount = mount(el, () => {
    parents += 1;
    const count = atom(0);
    ({ set } = count);

    return [<Child count={count} />, <Sibling count={count} />];
  });

  try {
    await until(() => el.textContent === "0reset");
    set?.(1);
    await until(() => el.textContent === "1reset");
    el.querySelector("button")?.click();
    await until(() => el.textContent === "2reset");
    expect([parents, readers, siblings]).toEqual([1, 3, 1]);
  } finally {
    unmount();
    el.remove();
  }
});

test("superseded child reads do not subscribe a pending replacement to a stale prop", async () => {
  const stale = Promise.withResolvers<true>();
  const fresh = Promise.withResolvers<true>();
  let renders = 0;
  let replace: (() => void) | undefined;
  let editOld: (() => void) | undefined;
  let editNew: (() => void) | undefined;

  const Child = async ({
    children,
    latest,
  }: {
    children: AtomHandle<number>[];
    latest: boolean;
  }) => {
    renders += 1;
    await (latest ? fresh : stale).promise;

    return <p>{children[0]?.()}</p>;
  };

  const el = shell();

  const unmount = mount(el, () => {
    const latest = atom(false);
    const old = atom(0);
    const current = atom(1);
    replace = () => latest.set(true);
    editOld = () => old.set(9);
    editNew = () => current.set(2);

    return (
      <Child key="same" latest={latest()}>
        {[latest() ? current : old]}
      </Child>
    );
  });

  try {
    await until(() => renders === 1);
    replace?.();
    await until(() => renders === 2);
    stale.resolve(true);
    await nextTask();
    fresh.resolve(true);
    await until(() => el.textContent === "1");
    editOld?.();
    await nextTask();
    expect(renders).toBe(2);
    editNew?.();
    await until(() => el.textContent === "2");
  } finally {
    unmount();
    el.remove();
  }
});

for (const staleFirst of [true, false]) {
  test(`stale post-await reads never subscribe another render (stale first: ${staleFirst})`, async () => {
    const sibling = Promise.withResolvers<true>();
    const stale = Promise.withResolvers<true>();
    const fresh = Promise.withResolvers<true>();
    let bump: (() => void) | undefined;
    let editA: (() => void) | undefined;
    let editB: (() => void) | undefined;
    let rendersA = 0;
    let rendersB = 0;

    const B = async () => {
      const own = atom(0);
      rendersB += 1;
      editB = () => own.update((n) => n + 1);
      await sibling.promise;

      return <b>{own()}</b>;
    };

    const A = async ({ latest }: { latest: boolean }) => {
      const own = atom(0);
      rendersA += 1;
      editA = () => own.update((n) => n + 1);
      await (latest ? fresh : stale).promise;

      return <i>{latest ? "new" : own()}</i>;
    };

    const el = shell();

    const unmount = mount(el, () => {
      const latest = atom(false);
      bump = () => latest.set(true);

      return [<B key="b" />, <A key="a" latest={latest()} />];
    });

    try {
      await until(() => rendersA === 1 && rendersB === 1);
      bump?.();
      await until(() => rendersA === 2);
      const [first, second] = staleFirst ? [stale, fresh] : [fresh, stale];
      first.resolve(true);
      await nextTask();
      second.resolve(true);
      await until(() => el.textContent === "new");
      sibling.resolve(true);
      await until(() => el.textContent === "0new");

      editA?.();
      await nextTask();
      expect([rendersA, rendersB]).toEqual([2, 1]);
      editB?.();
      await until(() => el.textContent === "1new");
      expect(rendersB).toBe(2);
    } finally {
      unmount();
      el.remove();
    }
  });
}

test("unmounting a pending async child releases its runtime work", async () => {
  const gate = Promise.withResolvers<boolean>();
  let started = false;
  let hide: (() => void) | undefined;
  let idleCalls = 0;

  const AsyncChild = async () => {
    started = true;
    await gate.promise;

    return <p class="late">late</p>;
  };

  const App = () => {
    const show = atom(true);
    hide = () => show.set(false);

    return <div>{show() ? <AsyncChild /> : <p class="off">off</p>}</div>;
  };

  const el = shell();

  const unmount = mount(el, App, {
    onIdle: () => {
      idleCalls += 1;
    },
  });

  await until(() => started);

  hide?.();
  await until(() => el.textContent === "off");
  gate.resolve(true);
  await until(() => idleCalls > 0);
  expect(el.textContent).toBe("off");

  unmount();
  el.remove();
});

test("ErrorBoundary reset restores fresh atom handles and subscriptions", async () => {
  let childRenders = 0;
  let bumpChild: (() => void) | undefined;
  let failChild: (() => void) | undefined;

  const Child = () => {
    childRenders += 1;
    const n = atom(0);
    const fail = atom(false);
    bumpChild = () => n.update((x) => x + 1);
    failChild = () => fail.set(true);

    if (fail()) {
      throw new Error("boom");
    }

    return (
      <button
        class="child"
        type="button"
        onclick={() => n.update((x) => x + 1)}
      >
        {n()}
      </button>
    );
  };

  const el = shell();

  const unmount = mount(el, () => (
    <ErrorBoundary
      fallback={({ error, reset }: { error: Error; reset: () => void }) => (
        <button class="retry" type="button" onclick={reset}>
          {error.message}
        </button>
      )}
    >
      <Child />
    </ErrorBoundary>
  ));

  await until(() => el.textContent === "0");

  el.querySelector<HTMLButtonElement>(".child")?.click();
  await until(() => el.textContent === "1");
  const beforeErrorRenders = childRenders;

  failChild?.();
  await until(() => el.textContent === "boom");
  const fallbackRenders = childRenders;

  const oldBump = bumpChild;
  oldBump?.();
  await nextTask();
  expect(el.textContent).toBe("boom");
  expect(childRenders).toBe(fallbackRenders);
  expect(beforeErrorRenders).toBeGreaterThan(0);

  el.querySelector<HTMLButtonElement>(".retry")?.click();
  await until(() => el.textContent === "0");
  const resetRenders = childRenders;
  oldBump?.();
  await nextTask();
  expect(el.textContent).toBe("0");
  expect(childRenders).toBe(resetRenders);

  el.querySelector<HTMLButtonElement>(".child")?.click();
  await until(() => el.textContent === "1");
  expect(childRenders).toBe(resetRenders + 1);

  unmount();
  el.remove();
});
