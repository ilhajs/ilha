// @jsxImportSource ../src
import { expect, spyOn, test } from "bun:test";

import * as Atom from "effect/reactivity/Atom";
import * as Schema from "effect/Schema";

import {
  IlhaError,
  atom,
  context,
  createContext,
  mount,
  renderToString,
} from "../src/index.ts";
import type { Component } from "../src/index.ts";

const mapAtom = Atom.map;

const settle = () => Bun.sleep(15);

/** Parse SSR output into a live host, the way a browser would. */
const serverHost = (html: string) => {
  const wrapper = document.createElement("div");
  wrapper.append(
    ...new DOMParser().parseFromString(html, "text/html").body.childNodes
  );
  document.body.append(wrapper);
  const host = wrapper.querySelector<HTMLElement>("[data-ilha]");

  if (!host) {
    throw new Error("host missing");
  }

  return { host, wrapper };
};

const hydrated = async (C: Component, html?: string) => {
  const { host, wrapper } = serverHost(html ?? (await renderToString(C)));
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  mount(host, C, { hydrate: true });
  await settle();
  const warnings = warn.mock.calls.length;
  warn.mockRestore();

  return { host, warnings, wrapper };
};

const Mixed = () => {
  const a = atom(Atom.make("shared"));
  const b = atom(7);

  return (
    <p>
      {a()}:{b()}
    </p>
  );
};

test("snapshot stays aligned when a derived atom precedes a plain atom", async () => {
  const html = await renderToString(Mixed);
  expect(html).toContain("shared:7");
  const { host, wrapper } = await hydrated(Mixed, html);
  expect(host.textContent).toBe("shared:7");
  wrapper.remove();
});

const Derived = () => {
  const base = atom(2);
  const doubled = atom(mapAtom(base.atom, (n: number) => n * 2));
  const label = atom("x");

  return (
    <p>
      {base()}:{doubled()}:{label()}
    </p>
  );
};

test("derived atoms are recomputed, not seeded from the snapshot", async () => {
  const html = await renderToString(Derived);
  const { host, wrapper } = serverHost(html);
  expect(host.textContent).toBe("2:4:x");
  // Tamper with the derived slot's position: only plain slots (base, label) exist.
  host.dataset.ilhaState = JSON.stringify({ v: [5, "y"] });
  mount(host, Derived, { hydrate: true });
  await settle();
  expect(host.textContent).toBe("5:10:y");
  wrapper.remove();
});

const Theme = createContext({ secret: "top-secret" });

const Reader = () => <b>{context(Theme)().secret}</b>;

const Provided = () => {
  const n = atom(3);

  return (
    <section>
      <Theme.Provider value={{ secret: "from-props" }}>
        <Reader />
      </Theme.Provider>
      <i>{n()}</i>
    </section>
  );
};

test("context provider values stay out of the snapshot", async () => {
  const html = await renderToString(Provided);
  expect(html).not.toContain("from-props&quot;");
  expect(html).toContain("data-ilha-state");

  const state =
    /data-ilha-state="(?<state>[^"]*)"/u.exec(html)?.groups?.state ?? "";

  expect(state).not.toContain("from-props");
  const { host, wrapper } = await hydrated(Provided, html);
  expect(host.querySelector("b")?.textContent).toBe("from-props");
  expect(host.querySelector("i")?.textContent).toBe("3");
  wrapper.remove();
});

const Raw = () => {
  const timer = atom.lazy(() => ({ id: 42 }), { snapshot: false });
  const n = atom(5);

  return (
    <p>
      {timer().id}:{n()}
    </p>
  );
};

test("snapshot: false keeps lazy refs out of the snapshot (SSR)", async () => {
  const html = await renderToString(Raw);

  const state =
    /data-ilha-state="(?<state>[^"]*)"/u.exec(html)?.groups?.state ?? "";

  expect(state).not.toContain("42");
  expect(state).toContain("5");
});

test("snapshot: false slots restart on hydration and keep later slots aligned", async () => {
  const { host, wrapper } = serverHost(await renderToString(Raw));
  host.dataset.ilhaState = JSON.stringify({ v: [9] });
  mount(host, Raw, { hydrate: true });
  await settle();
  expect(host.textContent).toBe("42:9");
  wrapper.remove();
});

const ISO = "2024-01-02T03:04:05.000Z";

const Dated = () => {
  const when = atom(new Date(ISO), { schema: Schema.Date });
  const value = when();

  return <p>{value instanceof Date ? value.toISOString() : "not-a-date"}</p>;
};

test("schema restores a real Date instance on hydration", async () => {
  let probe: (() => Date) | undefined;

  const Probed = () => {
    const when = atom(new Date(ISO), { schema: Schema.Date });
    probe = when;
    const value = when();

    return <p>{value instanceof Date ? value.toISOString() : "not-a-date"}</p>;
  };

  const { host, wrapper } = await hydrated(Probed);
  expect(host.textContent).toBe(ISO);
  expect(probe?.()).toBeInstanceOf(Date);
  wrapper.remove();
});

test("schema decodes the snapshot seed instead of reusing the initial value", async () => {
  const other = "2025-06-07T08:09:10.000Z";
  const { host, wrapper } = serverHost(await renderToString(Dated));
  // oxlint-disable-next-line unicorn/prefer-dom-node-dataset -- host is a generic Element
  host.setAttribute("data-ilha-state", JSON.stringify({ v: [other] }));
  mount(host, Dated, { hydrate: true });
  await settle();
  expect(host.textContent).toBe(other);
  wrapper.remove();
});

test("a seed that fails to decode falls back to the initial value", async () => {
  const { host, wrapper } = serverHost(await renderToString(Dated));
  // oxlint-disable-next-line unicorn/prefer-dom-node-dataset -- host is a generic Element
  host.setAttribute("data-ilha-state", JSON.stringify({ v: [42] }));
  mount(host, Dated, { hydrate: true });
  await settle();
  expect(host.textContent).toBe(ISO);
  wrapper.remove();
});

const LazyDated = () => {
  const state = atom.lazy(() => ({ at: new Date(ISO) }), {
    schema: Schema.Struct({ at: Schema.Date }),
  });

  const value = state();

  return (
    <p>{value.at instanceof Date ? value.at.toISOString() : "not-a-date"}</p>
  );
};

test("schema restores a lazy slot holding a Date on hydration", async () => {
  let probe: (() => Date) | undefined;

  const Probed = () => {
    const state = atom.lazy(() => ({ at: new Date(ISO) }), {
      schema: Schema.Struct({ at: Schema.Date }),
    });

    probe = () => state().at;
    const value = state();

    return (
      <p>{value.at instanceof Date ? value.at.toISOString() : "not-a-date"}</p>
    );
  };

  const { host, wrapper } = await hydrated(Probed);
  expect(host.textContent).toBe(ISO);
  expect(probe?.()).toBeInstanceOf(Date);
  wrapper.remove();
});

test("a lazy seed that fails to decode falls back to the initial value", async () => {
  const { host, wrapper } = serverHost(await renderToString(LazyDated));
  // oxlint-disable-next-line unicorn/prefer-dom-node-dataset -- host is a generic Element
  host.setAttribute("data-ilha-state", JSON.stringify({ v: [42] }));
  mount(host, LazyDated, { hydrate: true });
  await settle();
  expect(host.textContent).toBe(ISO);
  wrapper.remove();
});

const Counter = () => {
  const n = atom(1);

  return <button onclick={() => n.update((x: number) => x + 1)}>{n()}</button>;
};

const ComponentRoot = () => <Counter />;

test("component roots hydrate without a mismatch warning", async () => {
  const { host, warnings, wrapper } = await hydrated(ComponentRoot);
  expect(warnings).toBe(0);
  host.querySelector("button")?.click();
  await settle();
  expect(host.querySelector("button")?.textContent).toBe("2");
  wrapper.remove();
});

const FragmentRoot = () => (
  <>
    <h2>title</h2>
    <Counter />
  </>
);

test("fragment roots hydrate and keep the server nodes", async () => {
  const { host, wrapper } = serverHost(await renderToString(FragmentRoot));
  const heading = host.querySelector("h2");
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  mount(host, FragmentRoot, { hydrate: true });
  await settle();
  expect(warn).not.toHaveBeenCalled();
  warn.mockRestore();
  expect(host.querySelector("h2")).toBe(heading);
  host.querySelector("button")?.click();
  await settle();
  expect(host.querySelector("button")?.textContent).toBe("2");
  wrapper.remove();
});

const Form = () => {
  const n = atom(0);

  return (
    <form>
      <input name="q" />
      <button type="button" onclick={() => n.update((x: number) => x + 1)}>
        {n()}
      </button>
    </form>
  );
};

test("hydration keeps what was typed before the island woke", async () => {
  const { host, wrapper } = serverHost(await renderToString(Form));
  const input = host.querySelector("input");

  if (!input) {
    throw new Error("input missing");
  }

  input.value = "typed early";
  input.focus();
  mount(host, Form, { hydrate: true });
  await settle();
  expect(host.querySelector("input")).toBe(input);
  expect(input.value).toBe("typed early");
  host.querySelector("button")?.click();
  await settle();
  expect(host.querySelector("button")?.textContent).toBe("1");
  expect(input.value).toBe("typed early");
  wrapper.remove();
});

interface CircularNode {
  self?: CircularNode;
}

class CustomBox {
  readonly label = "box";
}

const WithSymbol = () => {
  const sym = atom.lazy(() => Symbol("x"));

  return <span>{sym().description}</span>;
};

const WithCustomClass = () => {
  const box = atom.lazy(() => new CustomBox());

  return <span>{box().label}</span>;
};

const WithNestedFn = () => {
  const ctrl = atom.lazy(() => ({ send: () => "hi" }));

  return <span>{ctrl().send()}</span>;
};

const WithDate = () => {
  const dt = atom(new Date(ISO));

  return <span>{dt().toISOString()}</span>;
};

const WithMap = () => {
  const map = atom.lazy(() => new Map([["a", 1]]));

  return <span>{map().size}</span>;
};

const WithBigInt = () => {
  const big = atom(10n);

  return <span>{String(big())}</span>;
};

const WithNonFinite = () => {
  const ratio = atom({ value: Number.POSITIVE_INFINITY });

  return <span>{String(ratio().value)}</span>;
};

const WithNaN = () => {
  const score = atom(Number.NaN);

  return <span>{String(score())}</span>;
};

const WithCircular = () => {
  const node = atom.lazy(() => {
    const obj: CircularNode = {};
    obj.self = obj;

    return obj;
  });

  return <span>{node().self ? "ok" : ""}</span>;
};

const ClientController = () => {
  const ctrl = atom.lazy(() => ({ send: () => "fired" }), {
    snapshot: false,
  });

  const out = atom("idle");

  return (
    <button type="button" onclick={() => out.set(ctrl().send())}>
      {out()}
    </button>
  );
};

const StaticOnly = () => {
  const map = atom.lazy(() => new Map([["k", "v"]]));

  return <span>{map().get("k")}</span>;
};

const SharedRef = () => {
  const shared = { ok: true };
  const pair = atom([shared, shared]);

  return <span>{pair().length}</span>;
};

const expectIlha008 = async (C: Component, expectedDetail: string) => {
  let caught: IlhaError | undefined;

  try {
    await renderToString(C);
  } catch (error) {
    caught = error instanceof IlhaError ? error : undefined;
  }

  expect(caught?.code).toBe("ILHA008");
  expect(caught?.message).toContain(`(${expectedDetail})`);
};

test("SSR rejects non-JSON-serializable atom values with ILHA008", async () => {
  await expectIlha008(WithNestedFn, "function");
  await expectIlha008(WithSymbol, "symbol");
  await expectIlha008(WithDate, "Date");
  await expectIlha008(WithMap, "Map");
  await expectIlha008(WithBigInt, "bigint");
  await expectIlha008(WithCustomClass, "CustomBox");
  await expectIlha008(WithCircular, "circular reference");
  await expectIlha008(WithNonFinite, "non-finite number");
  await expectIlha008(WithNaN, "non-finite number");
});

test("non-serializable atoms succeed with snapshot: false or renderToString({ snapshot: false })", async () => {
  const { host, wrapper } = await hydrated(ClientController);
  expect(host.querySelector("button")?.textContent).toBe("idle");
  host.querySelector("button")?.click();
  await settle();
  expect(host.querySelector("button")?.textContent).toBe("fired");
  wrapper.remove();

  const html = await renderToString(StaticOnly, { snapshot: false });
  expect(html).toContain("v");
});

test("shared non-circular plain objects pass SSR snapshot validation", async () => {
  const html = await renderToString(SharedRef);
  expect(html).toContain("2");
});
