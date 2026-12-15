// @jsxImportSource ilha
import { describe, expect, it } from "bun:test";

import { Effect, Schema } from "effect";
import * as Stream from "effect/Stream";
import { atom, renderToString } from "ilha";
import { render } from "ilha/test";

import { defineComponent, Subscription } from "./index";
import type { Helper } from "./index";

// oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
const Msg = Schema.TaggedUnion({
  GoOff: {},
  Ticked: { seen: Schema.Number },
  Toggle: {},
});

// oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
type Msg = typeof Msg.Type;

interface Model {
  readonly n: number;
  readonly off: boolean;
  readonly ticks: number;
}

let builds = 0;

const Ticks = Subscription.make(
  "ticks",
  (model: Model) => model.n,
  (n) => {
    builds += 1;

    return Stream.make(Msg.cases.Ticked.make({ seen: n }));
  }
);

const Toggler = defineComponent({
  message: Msg,
  model: Schema.Struct({
    n: Schema.Number,
    off: Schema.Boolean,
    ticks: Schema.Number,
  }),
  name: "Toggler",
}).make({
  init: () => ({ n: 0, off: false, ticks: 0 }),
  subscriptions: (model) => (model.off ? [] : [Ticks]),
  update: {
    GoOff: ($) => $.evolve({ off: true }),
    Ticked: ($, { seen }) =>
      seen === $.model.n ? $.evolve({ ticks: (t) => t + 1 }) : $,
    Toggle: ($) => $.evolve({ n: (n) => n + 1 }),
  },
  view: (h, model) => (
    <div>
      <output>
        {model.n}/{model.ticks}
      </output>
      <button data-testid="toggle" onclick={h.send(Msg.cases.Toggle.make({}))}>
        toggle
      </button>
      <button data-testid="off" onclick={h.send(Msg.cases.GoOff.make({}))}>
        off
      </button>
    </div>
  ),
});

const poll = async (
  done: () => boolean,
  deadline = Date.now() + 3000
): Promise<void> => {
  if (done()) {
    return;
  }

  if (Date.now() > deadline) {
    expect(done()).toBe(true);

    return;
  }

  await Bun.sleep(5);
  await poll(done, deadline);
};

describe("subscriptions", () => {
  it("starts on the client and restarts when deps change", async () => {
    builds = 0;
    const ui = render(() => <Toggler />);
    await poll(() => ui.text().includes("0/1"));
    expect(builds).toBe(1);
    await ui.click('[data-testid="toggle"]');
    await poll(() => ui.text().includes("1/2"));
    expect(builds).toBe(2);
    await ui.click('[data-testid="toggle"]');
    await poll(() => ui.text().includes("2/3"));
    expect(builds).toBe(3);
    expect(ui.errors).toEqual([]);
    ui.unmount();
  });

  it("stops the stream when the entry is removed", async () => {
    const SlowMsg = Schema.TaggedUnion({ Off: {}, Tock: {} });
    let runs = 0;

    const Slow = Subscription.make(
      "slow",
      () => 0,
      () => {
        runs += 1;

        return Stream.fromEffect(
          Effect.delay(
            Effect.succeed(SlowMsg.cases.Tock.make({})),
            "150 millis"
          )
        );
      }
    );

    const Stopper = defineComponent({
      message: SlowMsg,
      model: Schema.Struct({ off: Schema.Boolean, ticks: Schema.Number }),
      name: "Stopper",
    }).make({
      init: () => ({ off: false, ticks: 0 }),
      subscriptions: (model) => (model.off ? [] : [Slow]),
      update: {
        Off: ($) => $.evolve({ off: true }),
        Tock: ($) => $.evolve({ ticks: (t) => t + 1 }),
      },
      view: (h, model) => (
        <div>
          <output>{model.ticks}</output>
          <button
            data-testid="off"
            onclick={h.send(SlowMsg.cases.Off.make({}))}
          >
            off
          </button>
        </div>
      ),
    });

    runs = 0;
    const ui = render(() => <Stopper />);
    await ui.settled();
    expect(runs).toBe(1);
    await ui.click('[data-testid="off"]');
    await Bun.sleep(300);
    expect(ui.text()).toContain("0");
    expect(ui.errors).toEqual([]);
    ui.unmount();
  });

  it("does not run during server rendering", async () => {
    builds = 0;
    const html = await renderToString(() => <Toggler />);
    expect(html).toContain("0/0");
    expect(builds).toBe(0);
  });

  it("throws on duplicate subscription names", async () => {
    const Dup = Subscription.make(
      "dup",
      Stream.make(Msg.cases.Toggle.make({}))
    );

    const Doubled = defineComponent({
      message: Msg,
      model: Schema.Struct({
        n: Schema.Number,
        off: Schema.Boolean,
        ticks: Schema.Number,
      }),
      name: "Doubled",
    }).make({
      init: () => ({ n: 0, off: false, ticks: 0 }),
      subscriptions: () => [Dup, Dup],
      update: {
        GoOff: ($) => $,
        Ticked: ($) => $,
        Toggle: ($) => $,
      },
      view: (_h, model) => <p>{model.n}</p>,
    });

    const ui = render(() => <Doubled />);
    await ui.settled();
    expect(ui.errors.length).toBe(1);
    expect(String(ui.errors[0]?.message)).toMatch(/duplicate subscription/u);
    ui.unmount();
  });

  it("keeps an entry running when the name set changes around it", async () => {
    const FlipMsg = Schema.TaggedUnion({ Flip: {} });
    let runsA = 0;

    const A = Subscription.make(
      "a",
      Stream.unwrap(
        Effect.as(
          Effect.sync(() => {
            runsA += 1;
          }),
          Stream.never
        )
      )
    );

    const B = Subscription.make("b", Stream.empty);

    const Flipper = defineComponent({
      message: FlipMsg,
      model: Schema.Struct({ extra: Schema.Boolean }),
      name: "Flipper",
    }).make({
      init: () => ({ extra: false }),
      subscriptions: (model) => (model.extra ? [A, B] : [A]),
      update: {
        Flip: ($) => $.evolve({ extra: (extra) => !extra }),
      },
      view: (h, model) => (
        <div>
          <output>{model.extra ? "on" : "off"}</output>
          <button
            data-testid="flip"
            onclick={h.send(FlipMsg.cases.Flip.make({}))}
          >
            flip
          </button>
        </div>
      ),
    });

    runsA = 0;
    const ui = render(() => <Flipper />);
    await ui.settled();
    expect(runsA).toBe(1);
    await ui.click('[data-testid="flip"]');
    await poll(() => ui.text().includes("on"));
    await ui.click('[data-testid="flip"]');
    await poll(() => ui.text().includes("off"));
    await Bun.sleep(50);
    expect(runsA).toBe(1);
    expect(ui.errors).toEqual([]);
    ui.unmount();
  });

  it("commits props and clears the lazy cache before validation throws", async () => {
    // oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
    const FixMsg = Schema.TaggedUnion({ Fix: {} });

    // oxlint-disable-next-line eslint/no-redeclare -- intentional const+type pair
    type FixMsg = typeof FixMsg.Type;

    let recover: (() => void) | undefined;
    const Dup = Subscription.make("dup-check", Stream.never);
    const labels: string[] = [];

    const buildLabel = (h: Helper<{ readonly label: string }, FixMsg>) => {
      labels.push(h.props.label);

      return <b>{h.props.label}</b>;
    };

    const Throwing = defineComponent({
      message: FixMsg,
      model: Schema.Struct({ phase: Schema.Number }),
      name: "ThrowThenRecover",
      props: Schema.Struct({ label: Schema.String }),
    }).make({
      init: () => ({ phase: 0 }),
      subscriptions: (model, props) =>
        props.label === "b" && model.phase === 0 ? [Dup, Dup] : [Dup],
      update: {
        Fix: ($) => $.evolve({ phase: (phase) => phase + 1 }),
      },
      view: (h, model) => {
        recover = h.send(FixMsg.cases.Fix.make({}));

        return (
          <div>
            {h.lazy(buildLabel)}
            <output>{model.phase}</output>
          </div>
        );
      },
    });

    const ui = render(() => {
      const label = atom("a");

      return (
        <div>
          <Throwing props={{ label: label() }} />
          <button onclick={() => label.set("b")}>rename</button>
        </div>
      );
    });

    await ui.settled();
    expect(ui.query("b")?.textContent).toBe("a");
    expect(labels).toEqual(["a"]);

    await ui.click("button");
    expect(ui.errors).toHaveLength(1);
    expect(String(ui.errors[0]?.message)).toMatch(/duplicate subscription/u);

    recover?.();
    await ui.settled();
    expect(ui.query("b")?.textContent).toBe("b");
    expect(ui.query("output")?.textContent).toBe("1");
    expect(labels).toEqual(["a", "b"]);
    ui.unmount();
  });
});
