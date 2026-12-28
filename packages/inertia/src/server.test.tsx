// @jsxImportSource ilha
import { afterEach, describe, expect, it, spyOn } from "bun:test";

import type { Page } from "@inertiajs/core";
import type { View } from "ilha";

import { setLayoutProps } from "./app";
import { createInertiaApp } from "./create-inertia-app";
import type { InertiaAppOptions } from "./create-inertia-app";
import {
  Deferred,
  InfiniteScroll,
  usePoll,
  WhenMounted,
  WhenVisible,
} from "./extras";
import { Form, useForm } from "./form";
import { Head } from "./head";
import { Link } from "./link";
import { fakeHttp, setLocation, settle } from "./test-helpers";
import { usePage } from "./use-page";

const Everything = ({ name }: { name: string }): View => {
  const { flash } = usePage();
  const form = useForm("draft", { text: "" });
  usePoll(5);

  return (
    <main>
      <Head title={name}>
        <meta name="description" content={`<${name}>`} />
      </Head>
      <h1>{name}</h1>
      <p class="flash">{String(flash.message ?? "none")}</p>
      <Link href="/a" prefetch="mount">
        a
      </Link>
      <Form action="/b">
        {() => <input name="text" value={form.data.text} />}
      </Form>
      <Deferred data="stats" fallback="counting">
        counted
      </Deferred>
      <WhenVisible data="more" fallback="more">
        shown
      </WhenVisible>
      <WhenMounted fallback="waiting">mounted</WhenMounted>
      <InfiniteScroll data="list">
        <p>first</p>
      </InfiniteScroll>
    </main>
  );
};

const scrollProps = {
  list: {
    currentPage: 1,
    nextPage: null,
    pageName: "page",
    previousPage: null,
    reset: false,
  },
};

// What a backend sends when nothing else is there to say.
const pageJson = JSON.stringify({
  component: "Everything",
  props: { name: "</title><script>" },
  scrollProps,
  url: "/",
  version: "1",
});

const options = {
  resolve: () => ({ default: Everything }),
  title: (title: string) => `${title} - app`,
};

// What the happy-dom preload adds and a server does not have.
const BROWSER_ONLY = [
  "document",
  "Element",
  "history",
  "HTMLElement",
  "HTMLFormElement",
  "IntersectionObserver",
  "location",
  "MutationObserver",
  "window",
] as const;

const renderOnServer = async (
  app: InertiaAppOptions,
  json: string = pageJson
) => {
  const held = BROWSER_ONLY.map((name) =>
    Object.getOwnPropertyDescriptor(globalThis, name)
  );

  for (const name of BROWSER_ONLY) {
    Reflect.deleteProperty(globalThis, name);
  }

  try {
    const render = await createInertiaApp(app);

    if (!render) {
      throw new Error("createInertiaApp() mounted instead of rendering.");
    }

    // SAFETY: the protocol lets a server leave out the empty fields.
    return await render(JSON.parse(json) as Page);
  } finally {
    for (const [index, name] of BROWSER_ONLY.entries()) {
      Object.defineProperty(globalThis, name, held[index] ?? {});
    }
  }
};

const Banner = ({ banner }: { banner?: string }): View => (
  <p>banner: {banner ?? "none"}</p>
);

const Greedy = (): View => {
  setLayoutProps({ banner: "for one visitor" });

  return <p>page</p>;
};

describe("on the server", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("renders a page that uses everything", async () => {
    const { body, head } = await renderOnServer(options);

    expect(body).toContain('data-server-rendered="true"');
    expect(body).toContain("&lt;/title&gt;&lt;script&gt;</h1>");
    expect(body).toContain("none</p>");
    expect(body).toContain("counting");
    expect(body).toContain("waiting");
    expect(head.join("\n")).toContain(
      "&lt;/title&gt;&lt;script&gt; - app</title>"
    );
    expect(head.join("\n")).not.toContain("<script>");
  });

  it("never keeps layout props for the next request", async () => {
    await renderOnServer({
      layout: () => Banner,
      resolve: () => ({ default: Greedy }),
    });

    const { body } = await renderOnServer({
      layout: () => Banner,
      resolve: () => ({ default: () => <p>page</p> }),
    });

    expect(body).toContain("none");
    expect(body).not.toContain("for one visitor");
  });

  it("gives a form its address, and never GET for another method", async () => {
    const { body } = await renderOnServer({
      resolve: () => ({
        default: () => (
          <Form action="/users/1" method="delete">
            <input name="password" />
          </Form>
        ),
      }),
    });

    expect(body).toContain('action="/users/1"');
    expect(body).toContain('method="post"');
  });

  it("is taken over by the browser as it stands", async () => {
    const { body } = await renderOnServer(options);
    const warn = spyOn(console, "warn").mockImplementation(() => null);
    const error = spyOn(console, "error").mockImplementation(() => null);

    setLocation("http://localhost/");
    fakeHttp({ "/": { component: "Everything", scrollProps } });
    document.body.innerHTML = body;
    const heading = document.querySelector("h1");

    await createInertiaApp(options);
    await settle();

    expect(document.querySelector("main")?.textContent).toContain("mounted");
    expect(document.querySelector("h1")).toBe(heading);
    expect(warn).not.toHaveBeenCalled();
    expect(error.mock.calls).toEqual([]);
    warn.mockRestore();
    error.mockRestore();
  });
});
