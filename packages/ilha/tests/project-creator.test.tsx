// @jsxImportSource ../src
import { expect, test } from "bun:test";

import * as Atom from "effect/reactivity/Atom";
import { atom, mount } from "ilha";

const ProjectCreatorLike = () => {
  const name = atom("");
  const template = atom<"app" | "website">("app");
  const useBun = atom(false);

  const createCommand = atom(
    Atom.transform(template.atom, (get, templateAtom) => {
      const useBunValue = get(useBun.atom);
      const pm = useBunValue ? "bun" : "npm";
      const runner = useBunValue ? "bun" : "npm";
      const projectName = get(name.atom) ? ` ${get(name.atom)}` : "";
      const separator = useBunValue ? "" : " --";

      return `${runner} create vice${projectName}${separator} --template ${get(templateAtom)} --pm ${pm}`;
    })
  );

  return (
    <div>
      <input
        data-name
        value={name}
        oninput={(e: Event) => {
          const target = e.currentTarget;
          // SAFETY: oninput is bound to the painted input element.
          name.set((target as HTMLInputElement).value);
        }}
      />
      <label data-app-label>
        <input
          type="radio"
          name="template"
          value="app"
          checked={template() === "app"}
          onchange={() => template.set("app")}
        />
        app
      </label>
      <label data-website-label>
        <input
          type="radio"
          name="template"
          value="website"
          checked={template() === "website"}
          onchange={() => template.set("website")}
        />
        website
      </label>
      <button data-bun type="button" onclick={() => useBun.set(true)}>
        bun
      </button>
      <span data-cmd>{createCommand}</span>
    </div>
  );
};

const clickLabel = async (
  el: HTMLElement,
  selector: string,
  expectText: string
) => {
  const label = el.querySelector(selector);

  if (!(label instanceof HTMLElement)) {
    throw new TypeError(`${selector} missing`);
  }

  label.click();
  await Bun.sleep(5);
  const cmd = el.querySelector("[data-cmd]")?.textContent ?? "";
  expect(cmd).toContain(expectText);
};

const toggleRound = async (
  el: HTMLElement,
  remaining: number
): Promise<void> => {
  if (remaining <= 0) {
    return;
  }

  await clickLabel(el, "[data-website-label]", "--template website");
  await clickLabel(el, "[data-app-label]", "--template app");
  await toggleRound(el, remaining - 1);
};

test("derived command survives repeated template toggles", async () => {
  const el = document.createElement("div");
  document.body.append(el);
  const unmount = mount(el, ProjectCreatorLike);
  await Bun.sleep(10);

  const cmd = () => el.querySelector("[data-cmd]")?.textContent ?? "";

  expect(cmd()).toBe("npm create vice -- --template app --pm npm");

  await toggleRound(el, 5);

  const nameInput = el.querySelector("[data-name]");

  if (!(nameInput instanceof HTMLInputElement)) {
    throw new TypeError("[data-name] missing");
  }

  nameInput.value = "my-app";
  nameInput.dispatchEvent(new Event("input", { bubbles: true }));
  await Bun.sleep(5);
  expect(cmd()).toBe("npm create vice my-app -- --template app --pm npm");

  const bunBtn = el.querySelector("[data-bun]");

  if (!(bunBtn instanceof HTMLButtonElement)) {
    throw new TypeError("[data-bun] missing");
  }

  bunBtn.click();
  await Bun.sleep(5);
  expect(cmd()).toBe("bun create vice my-app --template app --pm bun");

  nameInput.value = "";
  nameInput.dispatchEvent(new Event("input", { bubbles: true }));
  await Bun.sleep(5);
  expect(cmd()).toBe("bun create vice --template app --pm bun");

  unmount();
  el.remove();
});
