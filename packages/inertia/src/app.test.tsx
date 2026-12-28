// @jsxImportSource ilha
import { afterEach, describe, expect, it } from "bun:test";

import { router } from "@inertiajs/core";
import type { HttpRequestConfig } from "@inertiajs/core";
import { atom } from "ilha";
import type { View } from "ilha";
import { render } from "ilha/test";

import { PageContext } from "./context";
import { createInertiaApp } from "./create-inertia-app";
import { Head } from "./head";
import { Link } from "./link";
import {
  currentPath,
  fakeHttp,
  seedDocument,
  setLocation,
  settle,
  testPage,
} from "./test-helpers";
import type { InertiaPageComponent } from "./types";
import { usePage } from "./use-page";

const Home = (): View => {
  const page = usePage<{ name: string }>();

  return (
    <main>
      <h1>home</h1>
      <span class="who">{page.props.name}</span>
      <Link class="to-about" href="/about">
        about
      </Link>
    </main>
  );
};

const About = (): View => {
  const visits = atom(0);

  return (
    <main>
      <h1>about</h1>
      <button
        type="button"
        class="visit"
        onclick={() => visits.update((n) => n + 1)}
      >
        visits {visits()}
      </button>
    </main>
  );
};

const Layout = ({ children }: { children?: View }): View => {
  const clicks = atom(0);

  return (
    <div class="layout">
      <button
        type="button"
        class="layout-clicks"
        onclick={() => clicks.update((n) => n + 1)}
      >
        clicks {clicks()}
      </button>
      {children}
    </div>
  );
};

const HomeWithLayout: InertiaPageComponent = () => (
  <main>
    <h1>home</h1>
  </main>
);

HomeWithLayout.layout = Layout;

const AboutWithLayout: InertiaPageComponent = () => (
  <main>
    <h1>about</h1>
  </main>
);

AboutWithLayout.layout = Layout;

const Titled = (): View => (
  <main>
    <Head title="About us">
      <meta name="description" content="about page" />
    </Head>
    <h1>titled</h1>
  </main>
);

const OptionsProbes = (): View => (
  <PageContext.Provider value={testPage("home", {}, "/")}>
    <Link
      class="plain"
      href="/about"
      only={["users"]}
      except={["stats"]}
      headers={{ "X-Foo": "bar" }}
      queryStringArrayFormat="indices"
      replace
      viewTransition
      async
      preserveUrl
    >
      about
    </Link>
    <Link
      class="posted"
      href="/users"
      method="post"
      data={{ name: "Ada" }}
      headers={{ "X-Foo": "bar" }}
      preserveState={false}
    >
      save
    </Link>
  </PageContext.Provider>
);

const PrefetchHome = (): View => (
  <main>
    <h1>home</h1>
    <Link class="about-link" href="/about" prefetch={["mount", "hover"]}>
      about
    </Link>
  </main>
);

const SlowAbout = (): Promise<View> =>
  Bun.sleep(60).then((): View => (
    <main>
      <h1>slow</h1>
    </main>
  ));

const resolveHome = (name: string) => {
  if (name === "home") {
    return { default: Home };
  }

  if (name === "about") {
    return { default: About };
  }

  if (name === "titled") {
    return { default: Titled };
  }

  throw new Error(`no page ${name}`);
};

const resolveLayout = (name: string) => {
  if (name === "home") {
    return { default: HomeWithLayout };
  }

  if (name === "about") {
    return { default: AboutWithLayout };
  }

  throw new Error(`no page ${name}`);
};

afterEach(() => {
  document.body.innerHTML = "";

  for (const el of document.head.querySelectorAll("[data-inertia]")) {
    el.remove();
  }
});

describe("createInertiaApp", () => {
  it("mounts the first page from the page script", async () => {
    setLocation("http://localhost/");
    seedDocument(testPage("home", { name: "Ada" }, "/"));
    fakeHttp({});

    await createInertiaApp({ resolve: resolveHome });
    await settle();

    expect(document.querySelector("h1")?.textContent).toBe("home");
    expect(document.querySelector(".who")?.textContent).toBe("Ada");
  });

  it("swaps the page on navigation", async () => {
    setLocation("http://localhost/");
    seedDocument(testPage("home", { name: "Ada" }, "/"));
    fakeHttp({ "/about": { component: "about" } });

    await createInertiaApp({ resolve: resolveHome });
    await settle();

    document.querySelector<HTMLAnchorElement>(".to-about")?.click();
    await settle();
    await settle();

    expect(currentPath()).toBe("/about");
    expect(document.querySelector("h1")?.textContent).toBe("about");
  });

  it("drops page atoms on a plain visit and keeps them with preserveState", async () => {
    setLocation("http://localhost/about");
    seedDocument(testPage("about", {}, "/about"));
    fakeHttp({ "/about": { component: "about" } });

    await createInertiaApp({ resolve: resolveHome });
    await settle();

    document.querySelector<HTMLButtonElement>(".visit")?.click();
    await settle();

    expect(document.querySelector(".visit")?.textContent).toContain("1");

    router.visit("/about", { preserveState: true });
    await settle();
    await settle();

    expect(document.querySelector(".visit")?.textContent).toContain("1");

    router.visit("/about");
    await settle();
    await settle();

    expect(document.querySelector(".visit")?.textContent).toContain("0");
  });

  it("keeps persistent layout atoms across visits", async () => {
    setLocation("http://localhost/");
    seedDocument(testPage("home", {}, "/"));
    fakeHttp({ "/about": { component: "about" } });

    await createInertiaApp({ resolve: resolveLayout });
    await settle();

    document.querySelector<HTMLButtonElement>(".layout-clicks")?.click();
    await settle();

    expect(document.querySelector(".layout-clicks")?.textContent).toContain(
      "1"
    );

    router.visit("/about");
    await settle();
    await settle();

    expect(document.querySelector("h1")?.textContent).toBe("about");
    expect(document.querySelector(".layout-clicks")?.textContent).toContain(
      "1"
    );
  });

  it("writes head tags on the client without duplicating them", async () => {
    setLocation("http://localhost/titled");
    seedDocument(testPage("titled", {}, "/titled"));
    fakeHttp({ "/titled": { component: "titled" } });

    await createInertiaApp({ resolve: resolveHome });
    await settle();

    expect(document.title).toBe("About us");
    expect(
      document.head
        .querySelector('meta[name="description"]')
        ?.getAttribute("content")
    ).toBe("about page");

    router.visit("/titled");
    await settle();
    await settle();

    expect(
      document.head.querySelectorAll('meta[name="description"]')
    ).toHaveLength(1);
    expect(document.head.querySelectorAll("title")).toHaveLength(1);
  });

  it("lets modifier clicks fall through to the browser", async () => {
    setLocation("http://localhost/");
    seedDocument(testPage("home", { name: "Ada" }, "/"));
    fakeHttp({ "/about": { component: "about" } });

    await createInertiaApp({ resolve: resolveHome });
    await settle();

    let visits = 0;

    const stop = router.on("start", () => {
      visits += 1;
    });

    const anchor = document.querySelector<HTMLAnchorElement>(".to-about");

    anchor?.dispatchEvent(
      new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        ctrlKey: true,
      })
    );
    await settle();
    stop();

    expect(visits).toBe(0);
  });

  it("keeps router options off the rendered element", async () => {
    setLocation("http://localhost/");

    const ui = render(OptionsProbes);
    await ui.settled();

    const html = ui.html();

    expect(html).toContain('href="/about"');
    expect(html).not.toContain("headers");
    expect(html).not.toContain("only=");
    expect(html).not.toContain("except");
    expect(html).not.toContain("ueryStringArrayFormat");
    expect(html).not.toContain("viewTransition");
    expect(html).not.toContain("preserveUrl");
    expect(html).not.toContain("async=");
    expect(html).not.toContain("replace");
    ui.unmount();
  });

  it("mount and hover prefetches share one cache entry", async () => {
    setLocation("http://localhost/");
    seedDocument(testPage("home", {}, "/"));

    const requests: HttpRequestConfig[] = [];

    fakeHttp({ "/about": { component: "about" } }, {}, (config) => {
      requests.push(config);
    });

    await createInertiaApp({
      resolve: (name) =>
        name === "home" ? { default: PrefetchHome } : { default: About },
    });
    await settle();
    await settle();

    const aboutCount = (): number =>
      requests.filter(
        (config) =>
          new URL(config.url, "http://localhost").pathname === "/about"
      ).length;

    expect(aboutCount()).toBe(1);

    document
      .querySelector(".about-link")
      ?.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
    await Bun.sleep(300);

    expect(aboutCount()).toBe(1);
  });

  it("fires router events after the new page has painted", async () => {
    setLocation("http://localhost/");
    seedDocument(testPage("home", {}, "/"));
    fakeHttp({ "/slow": { component: "slow" } });

    let finished = "";

    const stop = router.on("finish", () => {
      finished = document.querySelector("#app main")?.textContent ?? "missing";
    });

    await createInertiaApp({
      resolve: (name) =>
        name === "slow" ? { default: SlowAbout } : resolveHome(name),
    });
    await settle();

    router.visit("/slow");
    await settle();
    await settle();
    await settle();
    await settle();
    stop();

    expect(finished).toContain("slow");
  });
});
