// @jsxImportSource ilha
import { afterEach, describe, expect, it } from "bun:test";

import type { View } from "ilha";

import { createInertiaApp } from "./create-inertia-app";
import { Form, useForm } from "./form";
import type { InertiaForm } from "./form";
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
    fakeHttp({
      "/users": {
        component: "users/create",
        props: { echoed: "yes" },
      },
    });

    await createInertiaApp({ resolve: resolveForm });
    await settle();

    seen?.setData("name", "  Ada  ");
    seen?.transform((data) => ({ name: data.name.trim() }));
    await settle();

    seen?.post("/users");
    await settle();
    await settle();

    expect(document.querySelector(".done")?.textContent).toBe("true");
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
