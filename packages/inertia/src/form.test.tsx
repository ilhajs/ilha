// @jsxImportSource ilha
import { afterEach, describe, expect, it } from "bun:test";

import { http, HttpCancelledError } from "@inertiajs/core";
import type { HttpRequestConfig, UseFormSubmitOptions } from "@inertiajs/core";
import type { View } from "ilha";

import { createInertiaApp } from "./create-inertia-app";
import { Form, useForm } from "./form";
import type { InertiaForm, InertiaFormProps, InertiaFormSlot } from "./form";
import {
  fakeHttp,
  seedDocument,
  setLocation,
  settle,
  testPage,
} from "./test-helpers";

let seen: InertiaForm<{ name: string }> | null = null;

const UserForm = (): View => {
  const form = useForm({ name: "" });

  seen = form;

  return (
    <main>
      <input
        class="name"
        name="name"
        value={form.data.name}
        oninput={(event) => form.setData("name", event.currentTarget.value)}
      />
      <span class="error">{form.errors.name ?? ""}</span>
      <span class="dirty">{String(form.isDirty)}</span>
      <span class="done">{String(form.wasSuccessful)}</span>
    </main>
  );
};

const FormPage = (): View => (
  <Form class="user" action="/users" method="post">
    {({ errors, processing }) => (
      <>
        <input class="name" name="name" />
        <span class="error">{errors.name ?? ""}</span>
        <button type="submit" disabled={processing}>
          Save
        </button>
      </>
    )}
  </Form>
);

const Done = (): View => <p class="created">created</p>;

const resolveForm = (name: string) => {
  if (name === "users/done") {
    return { default: Done };
  }

  if (name === "users/form") {
    return { default: FormPage };
  }

  if (name === "users/create") {
    return { default: UserForm };
  }

  throw new Error(`no page ${name}`);
};

afterEach(() => {
  document.body.innerHTML = "";
  seen = null;
});

describe("useForm", () => {
  it("posts and marks success without an explicit preserveState", async () => {
    setLocation("http://localhost/users/create");
    seedDocument(testPage("users/create", {}, "/users/create"));
    fakeHttp({ "/users": { component: "users/create" } });

    await createInertiaApp({ resolve: resolveForm });
    await settle();

    seen?.setData("name", "Ada");
    await settle();

    expect(document.querySelector(".dirty")?.textContent).toBe("true");

    seen?.post("/users");
    await settle();
    await settle();

    expect(document.querySelector(".done")?.textContent).toBe("true");
    expect(document.querySelector(".dirty")?.textContent).toBe("false");
    expect(document.querySelector(".error")?.textContent).toBe("");
  });

  it("surfaces validation errors and keeps the input", async () => {
    setLocation("http://localhost/users/create");
    seedDocument(testPage("users/create", {}, "/users/create"));
    fakeHttp(
      {
        "/users": {
          component: "users/create",
          props: { errors: { name: "Name is required." } },
        },
      },
      { "/users": 422 }
    );

    await createInertiaApp({ resolve: resolveForm });
    await settle();

    seen?.setData("name", "Ada");
    await settle();

    seen?.post("/users");
    await settle();
    await settle();

    expect(document.querySelector(".error")?.textContent).toBe(
      "Name is required."
    );
    expect(document.querySelector(".done")?.textContent).toBe("false");
    expect(document.querySelector(".dirty")?.textContent).toBe("true");

    seen?.clearErrors("name");
    await settle();

    expect(document.querySelector(".error")?.textContent).toBe("");

    seen?.setError("name", "Still bad.");
    await settle();

    expect(document.querySelector(".error")?.textContent).toBe("Still bad.");

    seen?.reset();
    await settle();

    expect(document.querySelector(".dirty")?.textContent).toBe("false");
  });

  it("transforms data before submit", async () => {
    setLocation("http://localhost/users/create");
    seedDocument(testPage("users/create", {}, "/users/create"));
    const requests: HttpRequestConfig[] = [];

    fakeHttp({ "/users": { component: "users/create" } }, {}, (config) => {
      requests.push(config);
    });

    await createInertiaApp({ resolve: resolveForm });
    await settle();

    seen?.setData("name", "  Ada  ");
    seen?.transform((data) => ({ name: data.name.trim() }));
    await settle();

    seen?.post("/users");
    await settle();
    await settle();

    expect(requests[0]?.data).toEqual({ name: "Ada" });
  });

  it("submits the uncontrolled form and shows its own errors", async () => {
    setLocation("http://localhost/users/form");
    seedDocument(testPage("users/form", {}, "/users/form"));
    fakeHttp(
      {
        "/users": {
          component: "users/form",
          props: { errors: { name: "Name is required." } },
        },
      },
      { "/users": 422 }
    );

    await createInertiaApp({ resolve: resolveForm });
    await settle();

    document
      .querySelector("form.user")
      ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await settle();
    await settle();

    expect(document.querySelector(".error")?.textContent).toBe(
      "Name is required."
    );
  });

  it("submits the uncontrolled form and swaps the page on success", async () => {
    setLocation("http://localhost/users/form");
    seedDocument(testPage("users/form", {}, "/users/form"));
    fakeHttp({
      "/users": { component: "users/done", props: { created: true } },
    });

    await createInertiaApp({ resolve: resolveForm });
    await settle();

    document
      .querySelector("form.user")
      ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await settle();
    await settle();

    expect(document.querySelector(".created")?.textContent).toBe("created");
  });
});

interface Profile {
  name: string;
  address: { city: string };
}

/** Mount a page with one form and record what it sends. */
const openForm = async (
  Page: () => View,
  { latency = 0, status = 200, url = "/edit" } = {}
): Promise<HttpRequestConfig[]> => {
  const requests: HttpRequestConfig[] = [];

  const page = {
    component: "edit",
    props: status === 200 ? {} : { errors: { name: "No." } },
  };

  setLocation(`http://localhost${url}`);
  seedDocument(testPage("edit", {}, url));
  fakeHttp(
    { "/edit": page, "/save": page },
    { "/edit": status, "/save": status },
    (config) => {
      requests.push(config);
    },
    latency
  );
  await createInertiaApp({ resolve: () => ({ default: Page }) });
  await settle();

  return requests;
};

describe("useForm submissions", () => {
  let form: InertiaForm<Profile> | null = null;

  const Edit = (): View => {
    form = useForm<Profile>({ address: { city: "Porto" }, name: "" });

    return <p class="busy">{String(form.processing)}</p>;
  };

  const save = (options: UseFormSubmitOptions = {}) =>
    form?.post("/save", options);

  it("is not busy after a visit that onBefore rejects", async () => {
    const requests = await openForm(Edit);

    save({ onBefore: () => false });
    await settle();

    expect(requests).toHaveLength(0);
    expect(form?.processing).toBe(false);
  });

  it("sends its data with DELETE", async () => {
    const requests = await openForm(Edit);

    form?.setData("name", "Ada");
    form?.delete("/save");
    await settle();

    expect(requests[0]?.data).toMatchObject({ name: "Ada" });
  });

  it("clears the form with reset() in onSuccess", async () => {
    await openForm(Edit);

    form?.setData("name", "Ada");
    save({ onSuccess: () => form?.reset() });
    await settle();
    await settle();

    expect(form?.data.name).toBe("");
    expect(form?.isDirty).toBe(false);
  });

  it("keeps defaults that onSuccess sets", async () => {
    await openForm(Edit);

    form?.setData("name", "Ada");
    save({ onSuccess: () => form?.setDefaults("name", "Grace") });
    await settle();
    await settle();
    form?.reset();

    expect(form?.data.name).toBe("Grace");
  });

  it("resets and defaults a nested field", async () => {
    await openForm(Edit);

    form?.setData("address.city", "Faro");
    form?.setData("name", "Ada");
    form?.reset("address.city");

    expect(form?.data).toEqual({ address: { city: "Porto" }, name: "Ada" });

    form?.setDefaults("address.city", "Lisbon");
    form?.reset();

    expect(form?.data).toEqual({ address: { city: "Lisbon" }, name: "" });
  });

  it("resets some items of a list, with and without defaults", async () => {
    let draft: InertiaForm<{ items: string[] }> | null = null;

    await openForm(() => {
      draft = useForm<{ items: string[] }>({ items: ["first"] });

      return null;
    });

    // SAFETY: the page rendered, which set it.
    const opened = draft as InertiaForm<{ items: string[] }> | null;
    opened?.setData("items", ["A", "B", "C", "D"]);
    opened?.reset("items.1", "items.0", "items.2");

    expect(opened?.data).toEqual({ items: ["first", "D"] });
  });

  it("resets a field that has no default", async () => {
    let draft: InertiaForm<{ name?: string }> | null = null;

    await openForm(() => {
      draft = useForm<{ name?: string }>({});

      return null;
    });

    // SAFETY: the page rendered, which set it.
    const opened = draft as InertiaForm<{ name?: string }> | null;
    opened?.setData("name", "Ada");
    opened?.reset("name");

    expect(opened?.data).toEqual({});
    expect(opened?.isDirty).toBe(false);
  });

  it("stays busy until the last of two submissions is over", async () => {
    let latency = 20;
    let cancelled = 0;

    await openForm(Edit);

    http.setClient({
      request: async (config) => {
        const wait = latency;
        latency = 200;

        for (let waited = 0; waited < wait; waited += 5) {
          // eslint-disable-next-line no-await-in-loop -- waits like a slow network
          await Bun.sleep(5);

          if (config.signal?.aborted) {
            cancelled += 1;
            throw new HttpCancelledError();
          }
        }

        return {
          data: JSON.stringify(testPage("edit", {}, "/edit")),
          headers: { "x-inertia": "true" },
          status: 200,
        };
      },
    });

    save({ async: true });
    save({ async: true });
    await Bun.sleep(60);

    expect(form?.processing).toBe(true);

    form?.cancel();
    await settle();

    expect(cancelled).toBe(1);
    expect(form?.processing).toBe(false);
  });

  it("submits to the endpoint it was made with", async () => {
    let bound: InertiaForm<{ call: string }> | null = null;

    const requests = await openForm(() => {
      // A field named like a method of functions is still a field.
      bound = useForm("put", "/save", { call: "phone" });

      return null;
    });

    // SAFETY: the page rendered, which set it.
    (bound as InertiaForm<{ call: string }> | null)?.submit();
    await settle();

    expect(requests[0]?.method).toBe("put");
    expect(requests[0]?.data).toEqual({ call: "phone" });
  });
});

const nameInput = () =>
  document.querySelector<HTMLInputElement>("input[name=name]");

const type = async (value: string): Promise<void> => {
  const input = nameInput();

  if (input) {
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  await settle();
};

describe("Form", () => {
  let slot: InertiaFormSlot | null = null;

  const pageWith = (props: Omit<InertiaFormProps, "children">) => (): View => (
    <Form {...props}>
      {(form) => {
        slot = form;

        return (
          <>
            <input name="name" />
            <button type="submit" name="intent" value="publish">
              Publish
            </button>
            <span class="dirty">{String(form.isDirty)}</span>
          </>
        );
      }}
    </Form>
  );

  it("sends the button that submitted it", async () => {
    const requests = await openForm(
      pageWith({ action: "/save", method: "post" })
    );

    await type("Ada");
    document.querySelector("button")?.click();
    await settle();

    expect(requests[0]?.data).toEqual({ intent: "publish", name: "Ada" });
  });

  it("goes to the current URL, query and all, without an action", async () => {
    const requests = await openForm(pageWith({ method: "post" }), {
      url: "/edit?scope=archived",
    });

    slot?.submit();
    await settle();

    expect(requests[0]?.url).toEndWith("/edit?scope=archived");
  });

  it("transforms the fields before GET puts them in the URL", async () => {
    const requests = await openForm(
      pageWith({
        action: "/save",
        transform: (data) => ({ q: String(data.name).toLowerCase() }),
      })
    );

    await type("Ada");
    slot?.submit();
    await settle();

    expect(requests[0]?.url).toEndWith("/save?q=ada");
  });

  it("knows whether its inputs changed, and resets them", async () => {
    await openForm(pageWith({ action: "/save", method: "post" }));

    expect(document.querySelector(".dirty")?.textContent).toBe("false");

    await type("Grace");

    expect(document.querySelector(".dirty")?.textContent).toBe("true");

    slot?.reset("name");
    await settle();

    expect(nameInput()?.value).toBe("");
    expect(document.querySelector(".dirty")?.textContent).toBe("false");
  });

  it("resets after a success, or takes what was sent as defaults", async () => {
    await openForm(
      pageWith({ action: "/save", method: "post", resetOnSuccess: ["name"] })
    );
    await type("Grace");
    slot?.submit();
    await settle();
    await settle();

    expect(nameInput()?.value).toBe("");

    document.body.innerHTML = "";
    await openForm(
      pageWith({ action: "/save", method: "post", setDefaultsOnSuccess: true })
    );
    await type("Grace");
    slot?.submit();
    await settle();
    await settle();

    expect(nameInput()?.value).toBe("Grace");
    expect(document.querySelector(".dirty")?.textContent).toBe("false");
  });

  it("takes as defaults what was sent, not what was typed since", async () => {
    await openForm(
      pageWith({ action: "/save", method: "post", setDefaultsOnSuccess: true }),
      { latency: 60 }
    );
    await type("Ada");
    slot?.submit();
    await type("Grace");
    await Bun.sleep(80);

    expect(nameInput()?.value).toBe("Grace");
    expect(document.querySelector(".dirty")?.textContent).toBe("true");

    slot?.reset();

    expect(nameInput()?.value).toBe("Ada");
  });
});
