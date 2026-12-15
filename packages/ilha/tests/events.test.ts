import { expect, test } from "bun:test";

import * as Effect from "effect/Effect";

import { atom, h, mount } from "../src/index.ts";
import { jsx } from "../src/jsx-runtime.ts";
import { render } from "../src/test.ts";

test("event Effect is interrupted on unmount", async () => {
  let ran = false;

  const App = function* App() {
    yield {
      $$ilha: 1 as const,
      children: ["go"],
      props: {
        onclick: () =>
          Effect.sleep(40).pipe(
            Effect.tap(
              Effect.sync(() => {
                ran = true;
              })
            )
          ),
      },
      type: "button",
    };
  };

  const el = document.createElement("div");
  document.body.append(el);
  const unmount = mount(el, App);
  el.querySelector("button")?.click();
  unmount();
  await Bun.sleep(60);
  expect(ran).toBe(false);
  el.remove();
});

const ClickApp = function* ClickApp() {
  const count = atom(0);
  yield {
    $$ilha: 1 as const,
    children: ["Count: ", count],
    props: {
      onclick: () => count.update((n: number) => n + 1),
    },
    type: "button",
  };
};

test("click after unmount is a no-op", async () => {
  const el = document.createElement("div");
  document.body.append(el);
  const unmount = mount(el, ClickApp);
  await Bun.sleep(5);
  const btn = el.querySelector("button");

  if (!btn) {
    throw new Error("button missing");
  }

  btn.click();
  await Bun.sleep(5);
  expect(el.textContent).toContain("Count: 1");
  unmount();
  btn.click();
  await Bun.sleep(5);
  expect(el.textContent).toBe("");
  el.remove();
});

test("multiple events on one element", () => {
  const seen: string[] = [];

  const App = function* App() {
    yield {
      $$ilha: 1 as const,
      children: [],
      props: {
        onfocus: () => seen.push("focus"),
        oninput: () => seen.push("input"),
      },
      type: "input",
    };
  };

  const el = document.createElement("div");
  document.body.append(el);
  mount(el, App);
  const input = el.querySelector("input");

  if (!input) {
    throw new Error("input missing");
  }

  input.dispatchEvent(new Event("focus"));
  input.dispatchEvent(new Event("input"));
  expect(seen).toEqual(["focus", "input"]);
  el.remove();
});

test("ontoggle binds on details", () => {
  const seen: string[] = [];

  const App = function* App() {
    yield {
      $$ilha: 1 as const,
      children: [],
      props: {
        ontoggle: () => seen.push("toggle"),
      },
      type: "details",
    };
  };

  const el = document.createElement("div");
  document.body.append(el);
  mount(el, App);
  const details = el.querySelector("details");

  if (!details) {
    throw new Error("details missing");
  }

  details.dispatchEvent(new Event("toggle"));
  expect(seen).toEqual(["toggle"]);
  el.remove();
});

test("native currentTarget and stopPropagation match DOM delivery", () => {
  const seen: string[] = [];

  const App = () =>
    h(
      "div",
      {
        id: "parent",
        onclick: (event) => {
          seen.push(`parent:${event.currentTarget.id}`);
        },
      },
      h(
        "button",
        {
          id: "child",
          onclick: (event) => {
            seen.push(`child:${event.currentTarget.id}`);
            event.stopPropagation();
          },
          type: "button",
        },
        "go"
      )
    );

  const el = document.createElement("div");
  document.body.append(el);
  mount(el, App);
  const button = el.querySelector("button");

  if (!(button instanceof HTMLButtonElement)) {
    throw new TypeError("button missing");
  }

  button.click();
  expect(seen).toEqual(["child:child"]);
  el.remove();
});

test("removing the target during dispatch still reaches ancestors", () => {
  const seen: string[] = [];

  const App = () =>
    h(
      "div",
      {
        id: "grand",
        onclick: (event) => {
          seen.push(`grand:${event.currentTarget.id}`);
        },
      },
      h(
        "div",
        {
          id: "parent",
          onclick: (event) => {
            seen.push(`parent:${event.currentTarget.id}`);
          },
        },
        h(
          "button",
          {
            id: "child",
            onclick: (event) => {
              seen.push(`child:${event.currentTarget.id}`);
              event.currentTarget.remove();
            },
            type: "button",
          },
          "go"
        )
      )
    );

  const el = document.createElement("div");
  document.body.append(el);
  mount(el, App);
  const button = el.querySelector("button");

  if (!(button instanceof HTMLButtonElement)) {
    throw new TypeError("button missing");
  }

  button.click();
  expect(seen).toEqual(["child:child", "parent:parent", "grand:grand"]);
  expect(button.isConnected).toBe(false);
  el.remove();
});

test("non-click handlers replace and clear on rerender", async () => {
  const seen: string[] = [];
  let setMode: ((mode: number) => void) | undefined;
  let settleIdle: (() => void) | undefined;

  const waitIdle = (): Promise<void> => {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    settleIdle = () => {
      resolve(undefined);
    };

    return promise;
  };

  const onIdle = (): void => {
    settleIdle?.();
    settleIdle = undefined;
  };

  const App = () => {
    const mode = atom(0);
    setMode = (next) => mode.set(next);
    const current = mode();

    if (current === 0) {
      return h("input", {
        id: "field",
        oninput: (event) => {
          seen.push(`input:${event.currentTarget.id}`);
        },
      });
    }

    if (current === 1) {
      return h("input", {
        id: "field",
        onchange: (event) => {
          seen.push(`change:${event.currentTarget.id}`);
        },
      });
    }

    return h("input", { id: "field" });
  };

  const el = document.createElement("div");
  document.body.append(el);
  const firstIdle = waitIdle();
  const unmount = mount(el, App, { onIdle });
  await firstIdle;

  const findInput = (): HTMLInputElement => {
    const input = el.querySelector("input");

    if (!(input instanceof HTMLInputElement)) {
      throw new TypeError("input missing");
    }

    return input;
  };

  const input = findInput();
  input.dispatchEvent(new Event("input"));
  expect(seen).toEqual(["input:field"]);

  const secondIdle = waitIdle();
  setMode?.(1);
  await secondIdle;
  expect(findInput()).toBe(input);
  input.dispatchEvent(new Event("input"));
  input.dispatchEvent(new Event("change"));
  expect(seen).toEqual(["input:field", "change:field"]);

  const thirdIdle = waitIdle();
  setMode?.(2);
  await thirdIdle;
  expect(findInput()).toBe(input);
  input.dispatchEvent(new Event("change"));
  expect(seen).toEqual(["input:field", "change:field"]);
  unmount();
  el.remove();
});

test("nested mounts keep their own handlers and cleanup", () => {
  const seen: string[] = [];
  const outer = document.createElement("div");
  document.body.append(outer);

  mount(outer, () =>
    h(
      "section",
      {
        id: "outer",
        onclick: (event) => {
          seen.push(`outer:${event.currentTarget.id}`);
        },
      },
      h("div", { id: "inner-host" })
    )
  );
  const innerHost = outer.querySelector("#inner-host");

  if (!(innerHost instanceof HTMLElement)) {
    throw new TypeError("nested host missing");
  }

  const unmountInner = mount(innerHost, () =>
    h(
      "button",
      {
        id: "inner",
        onclick: (event) => {
          seen.push(`inner:${event.currentTarget.id}`);
        },
        type: "button",
      },
      "inner"
    )
  );

  const button = innerHost.querySelector("button");

  if (!(button instanceof HTMLButtonElement)) {
    throw new TypeError("inner button missing");
  }

  button.click();
  expect(seen).toEqual(["inner:inner", "outer:outer"]);

  unmountInner();
  button.click();
  expect(seen).toEqual(["inner:inner", "outer:outer"]);
  outer.remove();
});

test("string event handlers are never stored or bound", () => {
  const el = document.createElement("div");
  document.body.append(el);
  // @ts-expect-error onClick is not a known button prop; the runtime must ignore it.
  const button = h("button", { id: "b", onClick: "alert(1)" }, "x");

  mount(el, () => button);
  const painted = el.querySelector("button");

  if (!(painted instanceof HTMLButtonElement)) {
    throw new TypeError("button missing");
  }

  expect(painted.getAttribute("onClick")).toBeNull();
  expect(painted.getAttribute("onclick")).toBeNull();
  expect("__ilhaClick" in painted).toBe(false);
  expect("__ilhaClickBound" in painted).toBe(false);
  painted.click();
  el.remove();
});

for (const ssr of [false, true]) {
  test(`click and input use the first callable alias through updates (ssr: ${ssr})`, async () => {
    const seen: string[] = [];

    const record = (label: string) => () => {
      seen.push(label);
    };

    const a = record("a");
    const b = record("b");
    const c = record("c");

    const states = [
      { onclick: a, onClick: b, oninput: a, onInput: b },
      { onclick: c, onClick: b, oninput: c, onInput: b },
      { onClick: b, onInput: b },
      { onClick: b, onclick: a, onInput: b, oninput: a },
      { onClick: null, onclick: a, onInput: null, oninput: a },
      { onclick: null, oninput: null },
    ];

    const ui = render(
      () => {
        const mode = atom(0);

        return h(
          "div",
          null,
          h("button", { onclick: () => mode.update((n) => n + 1) }, "change"),
          jsx("my-button", states[mode()])
        );
      },
      { ssr }
    );

    try {
      await ui.settled();
      const button = ui.query("my-button");

      const check = (expected: string[]) => {
        expect(ui.query("my-button")).toBe(button);
        button?.dispatchEvent(new Event("click"));
        button?.dispatchEvent(new Event("input"));
        expect(seen.splice(0)).toEqual(expected);
      };

      check(["a", "a"]);
      await ui.click("button");
      check(["c", "c"]);
      await ui.click("button");
      check(["b", "b"]);
      await ui.click("button");
      check(["b", "b"]);
      await ui.click("button");
      check(["a", "a"]);
      await ui.click("button");
      check([]);
    } finally {
      ui.unmount();
    }
  });
}

test("cloned siblings bind their own first callable event aliases", async () => {
  const calls: string[] = [];

  const rows = Array.from({ length: 12 }, (_, id) => {
    const record = (name: string) => () => {
      calls.push(`${id}:${name}`);
    };

    return jsx("span", {
      onclick: record("click"),
      onClick: record("ignored"),
      oninput: record("input"),
      onInput: record("ignored"),
    });
  });

  const ui = render(() => h("div", null, ...rows));

  try {
    await ui.dispatch("span:last-child", new Event("click"));
    await ui.dispatch("span:nth-child(2)", new Event("input"));
    expect(calls).toEqual(["11:click", "1:input"]);
  } finally {
    ui.unmount();
  }
});
