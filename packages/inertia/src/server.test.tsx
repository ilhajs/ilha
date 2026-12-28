// @jsxImportSource ilha
import { afterEach, describe, expect, it, spyOn } from "bun:test";

import type { Page } from "@inertiajs/core";
import type { View } from "ilha";

import { createInertiaApp } from "./create-inertia-app";
import { Deferred, usePoll, WhenMounted, WhenVisible } from "./extras";
import { Form, useForm } from "./form";
import { Head } from "./head";
import { Link } from "./link";
import { fakeHttp, setLocation, settle } from "./test-helpers";
import type { InertiaComponent } from "./types";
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
    </main>
  );
};

// What a backend sends when nothing else is there to say.
const pageJson = JSON.stringify({
  component: "Everything",
  props: { name: "</title><script>" },
  url: "/",
  version: "1",
});

const options = {
  // SAFETY: the page object above has the props of this component.
  resolve: () => ({ default: Everything as InertiaComponent }),
  title: (title: string) => `${title} - app`,
};

// SAFETY: the happy-dom preload defines `window`; a server has none.
const scope = globalThis as { window?: Window };
const realWindow = scope.window;

const renderEverything = async () => {
  scope.window = undefined;

  try {
    const render = await createInertiaApp(options);

    if (!render) {
      throw new Error("createInertiaApp() mounted instead of rendering.");
    }

    // SAFETY: the protocol lets a server leave out the empty fields.
    return await render(JSON.parse(pageJson) as Page);
  } finally {
    scope.window = realWindow;
  }
};

describe("on the server", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("renders a page that uses everything", async () => {
    const { body, head } = await renderEverything();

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

  it("is taken over by the browser as it stands", async () => {
    const { body } = await renderEverything();
    const warn = spyOn(console, "warn").mockImplementation(() => null);
    const error = spyOn(console, "error").mockImplementation(() => null);

    setLocation("http://localhost/");
    fakeHttp({ "/": { component: "Everything" } });
    document.body.innerHTML = body;
    const heading = document.querySelector("h1");

    await createInertiaApp(options);
    await settle();

    expect(document.querySelector("main")?.textContent).toContain("mounted");
    expect(document.querySelector("h1")).toBe(heading);
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    warn.mockRestore();
    error.mockRestore();
  });
});
