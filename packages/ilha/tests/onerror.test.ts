import { expect, spyOn, test } from "bun:test";

import { ErrorBoundary, atom, h, mount } from "../src/index.ts";
import { render } from "../src/test.ts";

const App = () => {
  throw new Error("nope");
};

test("mount onError receives the failure as an Error", async () => {
  const logged = spyOn(console, "error").mockImplementation(() => {});
  const seen: Error[] = [];
  const el = document.createElement("div");
  document.body.append(el);
  mount(el, App, { onError: (e) => seen.push(e) });
  await Bun.sleep(10);
  expect(seen).toHaveLength(1);
  expect(seen[0]).toBeInstanceOf(Error);
  expect(seen[0]?.message).toBe("nope");
  logged.mockRestore();
  el.remove();
});

test("a partial keyed patch reports the original error and paints a fresh fallback", async () => {
  const logged = spyOn(console, "error").mockImplementation(() => {});
  const failure = new Error("widget value failed");

  const invalid = {
    toString: () => {
      throw failure;
    },
  };

  const attached: Element[] = [];

  const ui = render(() => {
    const broken = atom(false);

    return broken()
      ? [
          h("section", {
            ref: (node) => {
              if (node) {
                attached.push(node);
              }
            },
          }),
          h("my-widget", { "data-x": invalid, key: "a" }),
        ]
      : [
          h("p", { key: "a", onclick: () => broken.set(true) }, "change"),
          h("p", null, "other"),
        ];
  });

  try {
    await ui.click("p");
    expect(ui.errors).toEqual([failure]);
    expect(ui.query("[data-ilha-error]")?.textContent).toContain(
      failure.message
    );
    expect(attached).toEqual([]);
  } finally {
    ui.unmount();
    logged.mockRestore();
  }
});

const Boom = async () => {
  await Promise.resolve();
  throw new Error("nested");
};

const Page = () => ({
  $$ilha: 1 as const,
  children: [Boom],
  props: {},
  type: "div",
});

test("mount onError receives a nested failure no boundary caught", async () => {
  const logged = spyOn(console, "error").mockImplementation(() => {});
  const seen: Error[] = [];
  const el = document.createElement("div");
  document.body.append(el);
  mount(el, Page, { onError: (e) => seen.push(e) });
  await Bun.sleep(15);
  expect(seen.map((e) => e.message)).toEqual(["nested"]);
  expect(el.querySelector("[data-ilha-error]")?.textContent).toContain(
    "nested"
  );
  logged.mockRestore();
  el.remove();
});

test("an ErrorBoundary keeps a nested failure away from mount onError", async () => {
  const logged = spyOn(console, "error").mockImplementation(() => {});
  const seen: Error[] = [];
  const caught: Error[] = [];

  const Guarded = () =>
    h(ErrorBoundary, { onError: (e: Error) => caught.push(e) }, Boom);

  const el = document.createElement("div");
  document.body.append(el);
  mount(el, Guarded, { onError: (e) => seen.push(e) });
  await Bun.sleep(15);
  expect(caught.map((e) => e.message)).toEqual(["nested"]);
  expect(seen).toEqual([]);
  logged.mockRestore();
  el.remove();
});
