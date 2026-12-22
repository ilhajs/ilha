// @jsxImportSource ../src
import { expect, spyOn, test } from "bun:test";

import * as Atom from "effect/reactivity/Atom";
import * as Stream from "effect/Stream";

import {
  ErrorBoundary,
  atom,
  mount,
  renderToString,
  unsafe,
  watch,
} from "../src/index.ts";
import type { AtomHandle, Component } from "../src/index.ts";

const settle = () => Bun.sleep(20);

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

let deepBump: ((v: number) => void) | undefined;

const DeepLeaf = () => {
  const n = atom(0);
  deepBump = (v: number) => n.set(v);

  return (
    <button id="leaf" onclick={() => n.update((x: number) => x + 1)}>
      leaf {n()}
    </button>
  );
};

const DeepMid = () => (
  <section>
    <span>mid</span>
    <DeepLeaf />
  </section>
);

const DeepPage = () => (
  <main>
    <p>static</p>
    <DeepMid />
  </main>
);

test("nested components three levels deep keep their server nodes", async () => {
  const { host, wrapper } = serverHost(await renderToString(DeepPage));
  const leaf = host.querySelector("#leaf");
  const mid = host.querySelector("section");
  const main = host.querySelector("main");

  if (!leaf || !mid || !main) {
    throw new Error("server nodes missing");
  }

  mount(host, DeepPage, { hydrate: true });
  await settle();

  expect(host.querySelector("main")).toBe(main);
  expect(host.querySelector("section")).toBe(mid);
  expect(host.querySelector("#leaf")).toBe(leaf);

  leaf.click();
  await settle();
  expect(host.querySelector("#leaf")?.textContent).toBe("leaf 1");
  expect(host.querySelector("#leaf")).toBe(leaf);

  deepBump?.(7);
  await settle();
  expect(host.querySelector("#leaf")?.textContent).toBe("leaf 7");
  expect(host.querySelector("#leaf")).toBe(leaf);
  wrapper.remove();
});

let atomOutside: AtomHandle<number> | undefined;

const AtomPage = () => {
  const n = atom(0);
  atomOutside = n;

  return (
    <div>
      <em>label</em>
      {n}
    </div>
  );
};

test("an atom child keeps its server nodes and stays reactive", async () => {
  const { host, wrapper } = serverHost(await renderToString(AtomPage));
  const slot = host.querySelector("span[data-ilha-slot]");
  const label = host.querySelector("em");

  if (!slot || !label) {
    throw new Error("server nodes missing");
  }

  mount(host, AtomPage, { hydrate: true });
  await settle();

  expect(host.querySelector("em")).toBe(label);
  expect(host.querySelector("span[data-ilha-slot]")).toBe(slot);
  expect(slot.textContent).toBe("0");

  atomOutside?.set(3);
  await settle();
  expect(slot.textContent).toBe("3");
  expect(host.querySelector("span[data-ilha-slot]")).toBe(slot);
  wrapper.remove();
});

const AsyncSlow = async () => {
  const n = atom(99);
  await Bun.sleep(40);

  return (
    <em id="slow" onclick={() => n.set(100)}>
      slow {n()}
    </em>
  );
};

const AsyncPage = () => (
  <main>
    <p>static</p>
    <AsyncSlow />
  </main>
);

test("an async child shows server content until its render lands, with no flash", async () => {
  const { host, wrapper } = serverHost(await renderToString(AsyncPage));
  const slow = host.querySelector("#slow");

  if (!slow) {
    throw new Error("server nodes missing");
  }

  // Synchronous: the client render has not landed yet, so the server
  // content must still be in place rather than an empty host.
  mount(host, AsyncPage, { hydrate: true });
  expect(host.querySelector("#slow")).toBe(slow);
  expect(host.textContent).toContain("slow 99");

  await Bun.sleep(80);
  expect(host.querySelector("#slow")).toBe(slow);
  expect(host.textContent).toContain("slow 99");

  slow.click();
  // The async component re-runs its body, including the sleep, before painting.
  await Bun.sleep(80);
  expect(host.textContent).toContain("slow 100");
  expect(host.querySelector("#slow")).toBe(slow);
  wrapper.remove();
});

let genTick: AtomHandle<number> | undefined;

const GenTicker = function* GenTicker() {
  const n = atom(0);
  genTick = n;
  yield (
    <button id="tick" onclick={() => n.update((x: number) => x + 1)}>
      gen {n}
    </button>
  );
};

const GenPage = () => (
  <div>
    <p>async parent</p>
    <GenTicker />
  </div>
);

test("a generator child keeps its server nodes and stays reactive", async () => {
  const { host, wrapper } = serverHost(await renderToString(GenPage));
  const button = host.querySelector("#tick");

  if (!button) {
    throw new Error("server nodes missing");
  }

  mount(host, GenPage, { hydrate: true });
  await settle();

  expect(host.querySelector("#tick")).toBe(button);

  genTick?.set(5);
  await settle();
  expect(host.querySelector("#tick")?.textContent).toBe("gen 5");
  expect(host.querySelector("#tick")).toBe(button);

  host.querySelector("#tick")?.click();
  await settle();
  expect(host.querySelector("#tick")?.textContent).toBe("gen 6");
  expect(host.querySelector("#tick")).toBe(button);
  wrapper.remove();
});

let streamSource: AtomHandle<string> | undefined;

const StreamFeed = function* StreamFeed() {
  const s = atom("first");
  streamSource = s;
  yield Stream.map(Atom.toStream(s.atom), (value: string) => (
    <p id="feed">{value}</p>
  ));
};

const StreamPage = () => (
  <div>
    <p>static</p>
    <StreamFeed />
  </div>
);

test("a stream child shows one copy and follows later emissions", async () => {
  const { host, wrapper } = serverHost(await renderToString(StreamPage));
  mount(host, StreamPage, { hydrate: true });
  expect(host.textContent).toContain("first");
  await settle();

  streamSource?.set("second");
  await settle();
  expect(host.querySelectorAll("#feed")).toHaveLength(1);
  expect(host.querySelector("#feed")?.textContent).toBe("second");
  wrapper.remove();
});

const Feed = (value: string) => () => (
  <div>{Stream.make(<p id="feed">{value}</p>)}</div>
);

test("a stream that paints before adoption wins over the server's value", async () => {
  const { host, wrapper } = serverHost(await renderToString(Feed("server")));
  mount(host, Feed("client"), { hydrate: true });
  await settle();

  expect(host.querySelectorAll("#feed")).toHaveLength(1);
  expect(host.querySelector("#feed")?.textContent).toBe("client");
  wrapper.remove();
});

const Emptied = (view: string | null) => () => (
  <div>{Stream.make(view === null ? [] : [<p>{view}</p>])}</div>
);

test("a stream that paints nothing removes the server's content", async () => {
  const { host, wrapper } = serverHost(await renderToString(Emptied("server")));
  mount(host, Emptied(null), { hydrate: true });
  await settle();
  expect(host.querySelector("p")).toBeNull();
  wrapper.remove();
});

const BareRow = ({ name }: { name?: unknown }) => <li>{String(name)}</li>;
let bareReorder: ((names: string[]) => void) | undefined;

const BareRows = () => {
  const items = atom(["a", "b", "c"]);
  bareReorder = (names: string[]) => items.set(names);

  return items().map((name) => <BareRow key={name} name={name} />);
};

const BareList = () => (
  <ul>
    <BareRows />
  </ul>
);

test("a component that returns only keyed rows keeps the server's rows", async () => {
  const { host, wrapper } = serverHost(await renderToString(BareList));
  const [a, b, c] = host.querySelectorAll("li");
  mount(host, BareList, { hydrate: true });
  await settle();
  expect([...host.querySelectorAll("li")]).toEqual([a, b, c]);
  bareReorder?.(["c", "a"]);
  await settle();
  expect([...host.querySelectorAll("li")]).toEqual([c, a]);
  wrapper.remove();
});

let keyReorder: ((names: string[]) => void) | undefined;

const KeyRow = ({ name }: { name?: unknown }) => <li>{String(name)}</li>;

const KeyList = () => {
  const items = atom(["a", "b", "c"]);
  keyReorder = (names: string[]) => items.set(names);

  return (
    <ul>
      {items().map((name) => (
        <KeyRow key={name} name={name} />
      ))}
    </ul>
  );
};

test("a keyed list of components keeps rows across hydration and reorder", async () => {
  const { host, wrapper } = serverHost(await renderToString(KeyList));
  const rows = [...host.querySelectorAll("li")];
  const byText = new Map(rows.map((li) => [li.textContent, li]));

  if (rows.length !== 3) {
    throw new Error("server rows missing");
  }

  mount(host, KeyList, { hydrate: true });
  await settle();

  const after = [...host.querySelectorAll("li")];
  expect(after.map((li) => li.textContent)).toEqual(["a", "b", "c"]);

  for (const li of after) {
    expect(li).toBe(byText.get(li.textContent));
  }

  keyReorder?.(["c", "a", "b"]);
  await settle();
  const moved = [...host.querySelectorAll("li")];
  expect(moved.map((li) => li.textContent)).toEqual(["c", "a", "b"]);

  for (const li of moved) {
    expect(li).toBe(byText.get(li.textContent));
  }

  wrapper.remove();
});

let flipRenders = 0;

const FlipChild = () => {
  flipRenders += 1;

  return <p id="flip">{flipRenders === 1 ? "server" : "client"}</p>;
};

const FlipPage = () => (
  <div>
    <FlipChild />
  </div>
);

test("a component whose client output differs still ends correct, with no duplicates", async () => {
  flipRenders = 0;
  const { host, wrapper } = serverHost(await renderToString(FlipPage));
  expect(host.querySelector("#flip")?.textContent).toBe("server");

  mount(host, FlipPage, { hydrate: true });
  await settle();

  const flips = host.querySelectorAll("#flip");
  expect(flips.length).toBe(1);
  expect(flips[0]?.textContent).toBe("client");
  wrapper.remove();
});

let unsafeBump: ((v: number) => void) | undefined;

const UnsafeRaw = () => {
  const n = atom(0);
  unsafeBump = (v: number) => n.set(v);

  return (
    <div>
      {unsafe('<p id="raw">raw</p>')}
      <span id="count">{n()}</span>
    </div>
  );
};

const UnsafePage = () => (
  <main>
    <UnsafeRaw />
  </main>
);

test("unsafe children inside a nested component keep their server nodes", async () => {
  const { host, wrapper } = serverHost(await renderToString(UnsafePage));
  const raw = host.querySelector("#raw");
  const count = host.querySelector("#count");

  if (!raw || !count) {
    throw new Error("server nodes missing");
  }

  mount(host, UnsafePage, { hydrate: true });
  await settle();

  expect(host.querySelector("#raw")).toBe(raw);
  expect(host.querySelector("#count")).toBe(count);

  unsafeBump?.(2);
  await settle();
  expect(host.querySelector("#count")?.textContent).toBe("2");
  expect(host.querySelector("#raw")).toBe(raw);
  wrapper.remove();
});

let boundaryFail: AtomHandle<boolean> | undefined;

const BoundaryFlaky = () => {
  const broken = atom(false);
  boundaryFail = broken;

  if (broken()) {
    throw new Error("boom");
  }

  return <p id="ok">fine</p>;
};

const BoundaryApp = () => (
  <div>
    <ErrorBoundary
      fallback={({ error }: { error: Error }) => (
        <p id="fallback">{error.message}</p>
      )}
    >
      <BoundaryFlaky />
    </ErrorBoundary>
  </div>
);

test("an ErrorBoundary around a nested component keeps nodes, then catches", async () => {
  const { host, wrapper } = serverHost(await renderToString(BoundaryApp));
  const ok = host.querySelector("#ok");

  if (!ok) {
    throw new Error("server nodes missing");
  }

  mount(host, BoundaryApp, { hydrate: true });
  await settle();
  expect(host.querySelector("#ok")).toBe(ok);

  boundaryFail?.set(true);
  await settle();
  expect(host.querySelector("#fallback")?.textContent).toBe("boom");
  expect(host.querySelector("#ok")).toBeNull();
  wrapper.remove();
});

const FocusField = () => (
  <label>
    name
    <input id="name" name="q" />
  </label>
);

const FocusPage = () => (
  <main>
    <p>static</p>
    <FocusField />
  </main>
);

test("typed input and focus inside a nested component survive hydration", async () => {
  const { host, wrapper } = serverHost(await renderToString(FocusPage));
  const input = host.querySelector("#name");

  if (!(input instanceof HTMLInputElement)) {
    throw new TypeError("input missing");
  }

  input.value = "typed early";
  input.focus();

  mount(host, FocusPage, { hydrate: true });
  await settle();

  const after = host.querySelector("#name");

  expect(after).toBe(input);
  expect(input.value).toBe("typed early");
  expect(document.activeElement).toBe(input);
  wrapper.remove();
});

let unmountCleaned = 0;

const UnmountInner = () => {
  const n = atom(0);

  return <p id="inner">{n()}</p>;
};

const UnmountTracked = () => {
  watch.once(() => {
    unmountCleaned += 1;

    return () => {
      unmountCleaned += 10;
    };
  });

  return <UnmountInner />;
};

const UnmountPage = () => (
  <div>
    <UnmountTracked />
  </div>
);

test("unmount after hydration closes the adopted fibers", async () => {
  const html = await renderToString(UnmountPage);
  // watch.once also runs on the server; only count the client mount.
  unmountCleaned = 0;
  const { host, wrapper } = serverHost(html);
  const inner = host.querySelector("#inner");

  if (!inner) {
    throw new Error("server nodes missing");
  }

  const unmount = mount(host, UnmountPage, { hydrate: true });
  await settle();
  expect(host.querySelector("#inner")).toBe(inner);
  expect(unmountCleaned).toBe(1);

  unmount();
  expect(unmountCleaned).toBe(11);
  // The adopted content stays in place; only its fibers are gone.
  expect(host.querySelector("#inner")).toBe(inner);
  wrapper.remove();
});

let toggleShow: ((v: boolean) => void) | undefined;

const ToggleInner = () => {
  const n = atom(0);

  return (
    <button id="inner" onclick={() => n.update((x: number) => x + 1)}>
      inner {n()}
    </button>
  );
};

const TogglePage = () => {
  const show = atom(false);
  toggleShow = (v: boolean) => show.set(v);

  return (
    <main>
      {show() ? <p id="extra">extra</p> : null}
      <ToggleInner />
    </main>
  );
};

test("rerenders after hydration patch around the kept nested content", async () => {
  const { host, wrapper } = serverHost(await renderToString(TogglePage));
  const inner = host.querySelector("#inner");

  if (!inner) {
    throw new Error("server nodes missing");
  }

  mount(host, TogglePage, { hydrate: true });
  await settle();
  expect(host.querySelector("#inner")).toBe(inner);

  toggleShow?.(true);
  await settle();
  expect(host.querySelector("#extra")?.textContent).toBe("extra");
  expect(host.querySelector("#inner")).toBe(inner);

  toggleShow?.(false);
  await settle();
  expect(host.querySelector("#extra")).toBeNull();
  expect(host.querySelector("#inner")).toBe(inner);
  wrapper.remove();
});

const WarnInner = () => {
  const n = atom(1);

  return <span>{n()}</span>;
};

const WarnPage = () => (
  <div>
    <WarnInner />
  </div>
);

test("hydration of nested content logs no warnings", async () => {
  const { warnings, wrapper } = await hydrated(WarnPage);
  expect(warnings).toBe(0);
  wrapper.remove();
});

let nothingCount = 0;

const NothingChild = () => {
  nothingCount += 1;

  return nothingCount === 1 ? <p id="something">something</p> : undefined;
};

const NothingPage = () => (
  <div>
    <NothingChild />
  </div>
);

test("a hydrated component that renders nothing clears the server content", async () => {
  nothingCount = 0;
  const { host, wrapper } = serverHost(await renderToString(NothingPage));

  if (!host.querySelector("#something")) {
    throw new Error("server nodes missing");
  }

  mount(host, NothingPage, { hydrate: true });
  await settle();
  expect(host.querySelector("#something")).toBeNull();
  expect(host.textContent).toBe("");
  wrapper.remove();
});

let genNothingCount = 0;

const GenNothing = function* GenNothing() {
  genNothingCount += 1;

  if (genNothingCount === 1) {
    yield <p id="gen-something">something</p>;
  }
};

const GenNothingPage = () => (
  <div>
    <GenNothing />
  </div>
);

test("a hydrated generator that ends without a view clears the server content", async () => {
  genNothingCount = 0;
  const { host, wrapper } = serverHost(await renderToString(GenNothingPage));

  if (!host.querySelector("#gen-something")) {
    throw new Error("server nodes missing");
  }

  mount(host, GenNothingPage, { hydrate: true });
  await settle();
  expect(host.querySelector("#gen-something")).toBeNull();
  expect(host.textContent).toBe("");
  wrapper.remove();
});

let streamNothingCount = 0;

const StreamNothing = () => {
  streamNothingCount += 1;

  return streamNothingCount === 1
    ? Stream.succeed(<p id="stream-something">something</p>)
    : Stream.empty;
};

const StreamNothingPage = () => (
  <div>
    <StreamNothing />
  </div>
);

const LiveFeed = () => {
  const s = atom("live");

  return (
    <div>
      {Stream.map(Atom.toStream(s.atom), (value: string) => (
        <p>{value}</p>
      ))}
    </div>
  );
};

const LivePage = () => (
  <div>
    <LiveFeed />
  </div>
);

test("a live stream does not hold hydration idle", async () => {
  const { host, wrapper } = serverHost(await renderToString(LivePage));
  let idles = 0;
  mount(host, LivePage, {
    hydrate: true,
    onIdle: () => {
      idles += 1;
    },
  });
  await settle();
  await settle();
  expect(host.textContent).toContain("live");
  expect(idles).toBeGreaterThan(0);
  wrapper.remove();
});

test("a hydrated stream that completes without emitting clears the server content", async () => {
  streamNothingCount = 0;

  const { host, wrapper } = serverHost(await renderToString(StreamNothingPage));

  if (!host.querySelector("#stream-something")) {
    throw new Error("server nodes missing");
  }

  mount(host, StreamNothingPage, { hydrate: true });
  await settle();
  expect(host.querySelector("#stream-something")).toBeNull();
  expect(host.textContent).toBe("");
  wrapper.remove();
});
