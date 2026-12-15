// @jsxImportSource ilha
import { describe, expect, it } from "bun:test";

import { Effect, Schema } from "effect";
import type { View } from "ilha";
import { render } from "ilha/test";

import { Command, defineComponent } from "./index";
import type { Helper } from "./index";

// oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
const ChildMsg = Schema.TaggedUnion({
  Add: { amount: Schema.Number },
  Nudge: {},
});

// oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
type ChildMsg = typeof ChildMsg.Type;

// oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
const ChildEvent = Schema.TaggedUnion({
  Reached: { count: Schema.Number },
});

// oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
type ChildEvent = typeof ChildEvent.Type;

const Child = defineComponent({
  events: ChildEvent,
  message: ChildMsg,
  model: Schema.Struct({ count: Schema.Number }),
  name: "Child",
  props: Schema.Struct({ label: Schema.String }),
}).make({
  init: () => ({ count: 0 }),
  update: {
    Add: ($, { amount }) => {
      const count = $.model.count + amount;

      return $.set({ count }).emit(ChildEvent.cases.Reached.make({ count }));
    },
    Nudge: ($) => $.evolve({ count: (c) => c + 1 }),
  },
  view: (h, model) => (
    <div>
      <span>
        {h.props.label}:{model.count}
      </span>
      <button
        data-testid="add"
        onclick={h.send(ChildMsg.cases.Add.make({ amount: 1 }))}
      >
        add
      </button>
      <button
        data-testid="nudge"
        onclick={h.send(ChildMsg.cases.Nudge.make({}))}
      >
        nudge
      </button>
    </div>
  ),
});

// oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
const PageMsg = Schema.TaggedUnion({
  ParentBump: {},
  Reached: { count: Schema.Number },
});

// oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
type PageMsg = typeof PageMsg.Type;

let parentViews = 0;

const Page = defineComponent({
  message: PageMsg,
  model: Schema.Struct({ bumps: Schema.Number, total: Schema.Number }),
  name: "Page",
}).make({
  init: () => ({ bumps: 0, total: 0 }),
  update: {
    ParentBump: ($) => $.evolve({ bumps: (b) => b + 1 }),
    Reached: ($, { count }) => $.evolve({ total: (t) => t + count }),
  },
  view: (h, model) => {
    parentViews += 1;

    return (
      <div>
        <p>
          {model.total}/{model.bumps}
        </p>
        <button
          data-testid="parent"
          onclick={h.send(PageMsg.cases.ParentBump.make({}))}
        >
          parent
        </button>
        <Child
          props={{ label: "kid" }}
          onEmit={h.send((event: ChildEvent) =>
            PageMsg.cases.Reached.make({ count: event.count })
          )}
        />
      </div>
    );
  },
});

describe("parent and child", () => {
  it("forwards props and emits back to the parent", async () => {
    parentViews = 0;
    const ui = render(() => <Page />);
    await ui.settled();
    expect(ui.text()).toContain("kid:0");
    await ui.click('[data-testid="add"]');
    expect(ui.text()).toContain("kid:1");
    expect(ui.text()).toContain("1/0");
    expect(ui.errors).toEqual([]);
    ui.unmount();
  });

  it("re-renders the child without re-running the parent", async () => {
    parentViews = 0;
    const ui = render(() => <Page />);
    await ui.settled();
    const views = parentViews;
    await ui.click('[data-testid="nudge"]');
    expect(ui.text()).toContain("kid:1");
    expect(parentViews).toBe(views);
    expect(ui.errors).toEqual([]);
    ui.unmount();
  });

  it("keeps child state when the parent re-renders", async () => {
    parentViews = 0;
    const ui = render(() => <Page />);
    await ui.settled();
    await ui.click('[data-testid="nudge"]');
    expect(ui.text()).toContain("kid:1");
    await ui.click('[data-testid="parent"]');
    expect(ui.text()).toContain("kid:1");
    expect(ui.text()).toContain("0/1");
    expect(ui.errors).toEqual([]);
    ui.unmount();
  });

  it("logs an update throw and keeps the last model", async () => {
    const ThrowMsg = Schema.TaggedUnion({ Hit: {}, Safe: {} });

    const Thrower = defineComponent({
      message: ThrowMsg,
      model: Schema.Struct({ count: Schema.Number }),
      name: "Thrower",
    }).make({
      init: () => ({ count: 1 }),
      update: {
        Hit: () => {
          throw new Error("update boom");
        },
        Safe: ($) => $.evolve({ count: (c) => c + 1 }),
      },
      view: (h, model) => (
        <div>
          <output>{model.count}</output>
          <button
            data-testid="hit"
            onclick={h.send(ThrowMsg.cases.Hit.make({}))}
          >
            hit
          </button>
          <button
            data-testid="safe"
            onclick={h.send(ThrowMsg.cases.Safe.make({}))}
          >
            safe
          </button>
        </div>
      ),
    });

    const ui = render(() => <Thrower />);
    await ui.settled();
    await ui.click('[data-testid="hit"]');
    await ui.settled();
    expect(ui.query("output")?.textContent).toBe("1");
    expect(ui.errors).toEqual([]);
    await ui.click('[data-testid="safe"]');
    expect(ui.query("output")?.textContent).toBe("2");
    expect(ui.errors).toEqual([]);
    ui.unmount();
  });

  it("memoizes rows with h.lazy and skips rebuilding untouched items", async () => {
    const RowSchema = Schema.Struct({
      id: Schema.Number,
      label: Schema.String,
    });

    type Row = typeof RowSchema.Type;

    // oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
    const ListMsg = Schema.TaggedUnion({
      Duplicate: {},
      Remove: { id: Schema.Number },
      Replace: {},
      Select: { id: Schema.Number },
      Swap: {},
      UpdateFirst: {},
    });

    // oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
    type ListMsg = typeof ListMsg.Type;

    type ListH = Helper<unknown, ListMsg>;

    let headerBuilds = 0;
    const rowBuilds: string[] = [];

    const header = (h: ListH) => {
      headerBuilds += 1;

      return (
        <div>
          <button
            data-testid="swap"
            onclick={h.send(ListMsg.cases.Swap.make({}))}
          >
            swap
          </button>
          <button
            data-testid="update-first"
            onclick={h.send(ListMsg.cases.UpdateFirst.make({}))}
          >
            update
          </button>
          <button
            data-testid="replace"
            onclick={h.send(ListMsg.cases.Replace.make({}))}
          >
            replace
          </button>
          <button
            data-testid="dup"
            onclick={h.send(ListMsg.cases.Duplicate.make({}))}
          >
            dup
          </button>
        </div>
      );
    };

    const row = (h: ListH, item: Row, selected: boolean) => {
      rowBuilds.push(`${item.id}:${selected ? "on" : "off"}`);

      return (
        <tr key={String(item.id)} class={selected ? "danger" : ""}>
          <td>
            <button
              data-testid={`sel-${item.id}`}
              onclick={h.send(ListMsg.cases.Select.make({ id: item.id }))}
            >
              {item.label}
            </button>
          </td>
          <td>
            <button
              data-testid={`rm-${item.id}`}
              onclick={h.send(ListMsg.cases.Remove.make({ id: item.id }))}
            >
              x
            </button>
          </td>
        </tr>
      );
    };

    const List = defineComponent({
      message: ListMsg,
      model: Schema.Struct({
        rows: Schema.Array(RowSchema),
        selected: Schema.Number,
      }),
      name: "LazyList",
    }).make({
      init: () => ({
        rows: [
          { id: 1, label: "a" },
          { id: 2, label: "b" },
          { id: 3, label: "c" },
          { id: 4, label: "d" },
        ],
        selected: 0,
      }),
      update: {
        Duplicate: ($) => ({
          ...$.model,
          rows: [$.model.rows[0], $.model.rows[0]].filter(
            (r): r is Row => r !== undefined
          ),
        }),
        Remove: ($, { id }) => ({
          ...$.model,
          rows: $.model.rows.filter((r) => r.id !== id),
        }),
        Replace: () => ({
          rows: [
            { id: 10, label: "x" },
            { id: 11, label: "y" },
          ],
          selected: 0,
        }),
        Select: ($, { id }) => ({ ...$.model, selected: id }),
        Swap: ($) => {
          const rows = [...$.model.rows];
          const [, first, last] = rows;

          if (first && last) {
            rows[1] = last;
            rows[2] = first;
          }

          return { ...$.model, rows };
        },
        UpdateFirst: ($) => ({
          ...$.model,
          rows: $.model.rows.map((r, i) =>
            i === 0 ? { ...r, label: `${r.label}!` } : r
          ),
        }),
      },
      view: (h, model) => (
        <div>
          {h.lazy(header)}
          <table>
            <tbody>
              {model.rows.map((item) =>
                h.lazy(row, item, item.id === model.selected)
              )}
            </tbody>
          </table>
        </div>
      ),
    });

    const ui = render(() => <List />);
    await ui.settled();
    expect(headerBuilds).toBe(1);
    expect(rowBuilds).toEqual(["1:off", "2:off", "3:off", "4:off"]);

    const initialTrs = [...ui.queryAll("tbody > tr")];
    rowBuilds.length = 0;

    // Selecting row 2 rebuilds ONLY row 2.
    await ui.click('[data-testid="sel-2"]');
    expect(headerBuilds).toBe(1);
    expect(rowBuilds).toEqual(["2:on"]);
    expect(ui.queryAll("tbody > tr")[1]?.className).toBe("danger");
    expect([...ui.queryAll("tbody > tr")]).toEqual(initialTrs);

    // Swapping rows 2 and 3 rebuilds 0 rows and keeps exact TR identities.
    rowBuilds.length = 0;
    await ui.click('[data-testid="swap"]');
    expect(rowBuilds).toEqual([]);
    const afterSwap = [...ui.queryAll("tbody > tr")];
    expect(afterSwap[0]).toBe(initialTrs[0]);
    expect(afterSwap[1]).toBe(initialTrs[2]);
    expect(afterSwap[2]).toBe(initialTrs[1]);
    expect(afterSwap[3]).toBe(initialTrs[3]);

    // Updating row 0 rebuilds ONLY row 0.
    rowBuilds.length = 0;
    await ui.click('[data-testid="update-first"]');
    expect(rowBuilds).toEqual(["1:off"]);
    expect(ui.query('[data-testid="sel-1"]')?.textContent).toBe("a!");

    // Removing row 3 rebuilds 0 rows and drops exact TR node.
    rowBuilds.length = 0;
    await ui.click('[data-testid="rm-3"]');
    expect(rowBuilds).toEqual([]);
    expect([...ui.queryAll("tbody > tr")]).toEqual([
      initialTrs[0],
      initialTrs[1],
      initialTrs[3],
    ]);

    // Disjoint replace removes all old TRs and mounts fresh TR nodes.
    rowBuilds.length = 0;
    await ui.click('[data-testid="replace"]');
    expect(rowBuilds).toEqual(["10:off", "11:off"]);
    const replacedTrs = [...ui.queryAll("tbody > tr")];
    expect(replacedTrs).toHaveLength(2);
    expect(replacedTrs[0]).not.toBe(initialTrs[0]);
    expect(replacedTrs[1]).not.toBe(initialTrs[1]);

    // Duplicate first-arg in the same round renders both without poisoning cache.
    await ui.click('[data-testid="dup"]');
    expect(ui.queryAll("tbody > tr")).toHaveLength(2);
    expect(ui.errors).toEqual([]);
    ui.unmount();
  });

  it("invalidates lazy entries on props changes but not equal props", async () => {
    // oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
    const PropMsg = Schema.TaggedUnion({ Bump: {}, Rename: {} });

    // oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
    type PropMsg = typeof PropMsg.Type;

    const builds: string[] = [];

    type PropsHelper = Helper<{ readonly label: string }, PropMsg>;

    const zero = (lh: PropsHelper) => {
      builds.push(`zero:${lh.props.label}`);

      return [<b>{lh.props.label}</b>].values();
    };

    const one = (lh: PropsHelper, x: string) => {
      builds.push(`one:${lh.props.label}:${x}`);

      return (
        <i>
          {lh.props.label}:{x}
        </i>
      );
    };

    const two = (_lh: PropsHelper, id: number, on: boolean) => {
      builds.push(`two:${id}:${on}`);

      return <span>{on ? `${id}!` : String(id)}</span>;
    };

    const three = (
      _lh: PropsHelper,
      a: number,
      b: string | undefined,
      c: boolean
    ) => {
      builds.push(`three:${a}:${b}:${c}`);

      return (
        <em>
          {a}
          {b}
          {c ? "!" : ""}
        </em>
      );
    };

    const LazyChild = defineComponent({
      message: PropMsg,
      model: Schema.Struct({ n: Schema.Number }),
      name: "LazyPropsChild",
      props: Schema.Struct({ label: Schema.String }),
    }).make({
      init: () => ({ n: 0 }),
      update: {
        Bump: ($) => $.evolve({ n: (n) => n + 1 }),
        Rename: ($) => $,
      },
      view: (h, model) => (
        <div>
          {h.lazy(zero)}
          {h.lazy(one, "fixed")}
          {h.lazy(two, model.n + 1, true)}
          {h.lazy(three, model.n, undefined, false)}
          <output>{model.n}</output>
        </div>
      ),
    });

    const LazyParent = defineComponent({
      message: PropMsg,
      model: Schema.Struct({ label: Schema.String, rerender: Schema.Number }),
      name: "LazyPropsParent",
    }).make({
      init: () => ({ label: "a", rerender: 0 }),
      update: {
        Bump: ($) => $.evolve({ rerender: (r) => r + 1 }),
        Rename: ($) => $.evolve({ label: () => "b" }),
      },
      view: (h, model) => (
        <div>
          <button
            data-testid="lazy-bump"
            onclick={h.send(PropMsg.cases.Bump.make({}))}
          >
            bump
          </button>
          <button
            data-testid="lazy-rename"
            onclick={h.send(PropMsg.cases.Rename.make({}))}
          >
            rename
          </button>
          <LazyChild props={{ label: model.label }} />
        </div>
      ),
    });

    const ui = render(() => <LazyParent />);
    await ui.settled();
    expect(builds).toEqual([
      "zero:a",
      "one:a:fixed",
      "two:1:true",
      "three:0:undefined:false",
    ]);

    // Parent rerenders with an equal props bag: cached entries stay.
    builds.length = 0;
    await ui.click('[data-testid="lazy-bump"]');
    expect(builds).toEqual([]);
    expect(ui.query("b")?.textContent).toBe("a");

    // A real props change drops every cached entry.
    await ui.click('[data-testid="lazy-rename"]');
    expect(builds).toEqual([
      "zero:b",
      "one:b:fixed",
      "two:1:true",
      "three:0:undefined:false",
    ]);
    expect(ui.query("b")?.textContent).toBe("b");
    expect(ui.query("i")?.textContent).toBe("b:fixed");
    expect(ui.errors).toEqual([]);
    ui.unmount();
  });

  it("evicts lazy builders that a render stops using", async () => {
    // oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
    const ModeMsg = Schema.TaggedUnion({ SetA: {}, SetB: {}, SetNone: {} });

    // oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
    type ModeMsg = typeof ModeMsg.Type;

    const builds: string[] = [];

    const buildA = (_h: Helper<unknown, ModeMsg>) => {
      builds.push("a");

      return <span>a</span>;
    };

    const buildB = (_h: Helper<unknown, ModeMsg>) => {
      builds.push("b");

      return <span>b</span>;
    };

    const Toggle = defineComponent({
      message: ModeMsg,
      model: Schema.Struct({ mode: Schema.String }),
      name: "LazyToggle",
    }).make({
      init: () => ({ mode: "a" }),
      update: {
        SetA: ($) => $.set({ mode: "a" }),
        SetB: ($) => $.set({ mode: "b" }),
        SetNone: ($) => $.set({ mode: "none" }),
      },
      view: (h, model) => (
        <div>
          <button
            data-testid="lazy-a"
            onclick={h.send(ModeMsg.cases.SetA.make({}))}
          >
            a
          </button>
          <button
            data-testid="lazy-b"
            onclick={h.send(ModeMsg.cases.SetB.make({}))}
          >
            b
          </button>
          <button
            data-testid="lazy-none"
            onclick={h.send(ModeMsg.cases.SetNone.make({}))}
          >
            none
          </button>
          {model.mode === "a" && h.lazy(buildA)}
          {model.mode === "b" && h.lazy(buildB)}
        </div>
      ),
    });

    const ui = render(() => <Toggle />);
    await ui.settled();
    expect(builds).toEqual(["a"]);
    await ui.click('[data-testid="lazy-b"]');
    expect(builds).toEqual(["a", "b"]);
    await ui.click('[data-testid="lazy-none"]');
    expect(builds).toEqual(["a", "b"]);
    await ui.click('[data-testid="lazy-a"]');
    expect(builds).toEqual(["a", "b", "a"]);
    expect(ui.errors).toEqual([]);
    ui.unmount();
  });

  it("starts the deferred runner when an update first issues a command", async () => {
    // oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
    const DeferredMsg = Schema.TaggedUnion({
      Inc: {},
      Run: {},
      RunDone: {},
    });

    // oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
    type DeferredMsg = typeof DeferredMsg.Type;

    const RunCmd = Command.make("RunCmd", () =>
      Effect.succeed(DeferredMsg.cases.RunDone.make({}))
    );

    const Deferred = defineComponent({
      message: DeferredMsg,
      model: Schema.Struct({ n: Schema.Number }),
      name: "DeferredRunner",
    }).make({
      init: () => ({ n: 0 }),
      update: {
        Inc: ($) => $.evolve({ n: (n) => n + 1 }),
        Run: ($) => $.run(RunCmd()),
        RunDone: ($) => $.evolve({ n: (n) => n + 10 }),
      },
      view: (h, model) => (
        <div>
          <output>{model.n}</output>
          <button
            data-testid="deferred-inc"
            onclick={h.send(DeferredMsg.cases.Inc.make({}))}
          >
            inc
          </button>
          <button
            data-testid="deferred-run"
            onclick={h.send(DeferredMsg.cases.Run.make({}))}
          >
            run
          </button>
        </div>
      ),
    });

    const ui = render(() => <Deferred />);
    await ui.settled();
    await ui.click('[data-testid="deferred-inc"]');
    expect(ui.query("output")?.textContent).toBe("1");
    await ui.click('[data-testid="deferred-run"]');
    expect(ui.query("output")?.textContent).toBe("11");
    expect(ui.errors).toEqual([]);
    ui.unmount();
  });

  it("materializes nested iterators in cached lazy views without cloning unaffected VNodes", async () => {
    // oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
    const BumpMsg = Schema.TaggedUnion({ Bump: {} });

    // oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
    type BumpMsg = typeof BumpMsg.Type;

    const builds: string[] = [];
    const mixedViews: unknown[] = [];
    const stable = <em>stable</em>;

    const buildNested = (_h: Helper<unknown, BumpMsg>) => {
      builds.push("nested");

      return [["A"].values()];
    };

    const buildVNode = (_h: Helper<unknown, BumpMsg>) => {
      builds.push("vnode");

      return <p>{["B"].values()}</p>;
    };

    const buildMixed = (_h: Helper<unknown, BumpMsg>) => {
      builds.push("mixed");

      return [stable, ["C"].values()];
    };

    const LazyIterators = defineComponent({
      message: BumpMsg,
      model: Schema.Struct({ n: Schema.Number }),
      name: "LazyIterators",
    }).make({
      init: () => ({ n: 0 }),
      update: {
        Bump: ($) => $.evolve({ n: (n) => n + 1 }),
      },
      view: (h, model) => {
        const mixed = h.lazy(buildMixed);
        mixedViews.push(mixed);

        return (
          <div>
            {h.lazy(buildNested)}
            {h.lazy(buildVNode)}
            {mixed}
            <output>{model.n}</output>
            <button
              data-testid="iter-bump"
              onclick={h.send(BumpMsg.cases.Bump.make({}))}
            >
              bump
            </button>
          </div>
        );
      },
    });

    const ui = render(() => <LazyIterators />);
    await ui.settled();
    expect(ui.text()).toContain("A");
    expect(ui.text()).toContain("B");
    expect(ui.text()).toContain("C");
    expect(ui.text()).toContain("stable");
    expect(builds).toHaveLength(3);
    const [firstMixed] = mixedViews;
    expect(Array.isArray(firstMixed)).toBe(true);

    if (Array.isArray(firstMixed)) {
      expect(firstMixed[0]).toBe(stable);
    }

    // Cache hits reuse the materialized views without re-consuming iterators.
    await ui.click('[data-testid="iter-bump"]');
    expect(builds).toHaveLength(3);
    expect(ui.text()).toContain("A");
    expect(ui.text()).toContain("B");
    expect(ui.text()).toContain("C");
    expect(mixedViews[1]).toBe(mixedViews[0]);
    expect(ui.errors).toEqual([]);
    ui.unmount();
  });

  it("evicts a lazy key after a recursive same-key rebuild", async () => {
    // oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
    const SetMsg = Schema.TaggedUnion({
      Set: { mode: Schema.String },
    });

    // oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
    type SetMsg = typeof SetMsg.Type;

    const builds: string[] = [];

    const build = (
      h: Helper<unknown, SetMsg>,
      key: string,
      depth: number
    ): View => {
      builds.push(`${key}:${depth}`);

      if (depth === 0) {
        return <span>{key}</span>;
      }

      return <div>{h.lazy(build, key, depth - 1)}</div>;
    };

    const RecursiveLazy = defineComponent({
      message: SetMsg,
      model: Schema.Struct({ mode: Schema.String }),
      name: "RecursiveLazy",
    }).make({
      init: () => ({ mode: "a" }),
      update: {
        Set: ($, { mode }) => $.set({ mode }),
      },
      view: (h, model) => (
        <div>
          {h.lazy(build, model.mode, 1)}
          <button
            data-testid="lazy-mode-a"
            onclick={h.send(SetMsg.cases.Set.make({ mode: "a" }))}
          >
            a
          </button>
          <button
            data-testid="lazy-mode-b"
            onclick={h.send(SetMsg.cases.Set.make({ mode: "b" }))}
          >
            b
          </button>
        </div>
      ),
    });

    const ui = render(() => <RecursiveLazy />);
    await ui.settled();
    expect(ui.text()).toContain("a");
    expect(builds).toEqual(["a:1", "a:0"]);

    builds.length = 0;
    await ui.click('[data-testid="lazy-mode-b"]');
    expect(ui.text()).toContain("b");
    expect(builds).toEqual(["b:1", "b:0"]);

    builds.length = 0;
    await ui.click('[data-testid="lazy-mode-a"]');
    expect(ui.text()).toContain("a");
    expect(builds).toEqual(["a:1", "a:0"]);
    expect(ui.errors).toEqual([]);
    ui.unmount();
  });

  it("redecodes props mutated in place on a local rerender", async () => {
    // oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
    const BumpMsg = Schema.TaggedUnion({ Bump: {} });

    // oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
    type BumpMsg = typeof BumpMsg.Type;

    const bag = { label: "a" };

    const MutableProps = defineComponent({
      message: BumpMsg,
      model: Schema.Struct({ n: Schema.Number, seen: Schema.String }),
      name: "MutableProps",
      props: Schema.Struct({ label: Schema.String }),
    }).make({
      init: (_$, props) => ({ n: 0, seen: props.label }),
      update: {
        Bump: ($) =>
          $.evolve({
            n: (n) => n + 1,
            seen: () => $.props.label,
          }),
      },
      view: (h, model) => (
        <div>
          <b>
            {h.props.label}:{model.n}:{model.seen}
          </b>
          <button
            data-testid="props-bump"
            onclick={h.send(BumpMsg.cases.Bump.make({}))}
          >
            bump
          </button>
        </div>
      ),
    });

    const ui = render(() => <MutableProps props={bag} />);
    await ui.settled();
    expect(ui.query("b")?.textContent).toBe("a:0:a");

    bag.label = "b";
    await ui.click('[data-testid="props-bump"]');
    expect(ui.query("b")?.textContent).toBe("b:1:a");
    await ui.click('[data-testid="props-bump"]');
    expect(ui.query("b")?.textContent).toBe("b:2:b");
    expect(ui.errors).toEqual([]);
    ui.unmount();
  });
});
