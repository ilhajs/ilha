// @jsxImportSource ../src
import { expect, test } from "bun:test";

import { atom, h, unsafe } from "../src/index.ts";
import { render } from "../src/test.ts";

for (const ssr of [false, true]) {
  test(`keyed edits retain only matching rows and update listeners (ssr: ${ssr})`, async () => {
    const clicked: string[] = [];
    const initial = Array.from({ length: 12 }, (_, i) => i);
    const changed = [0, 9, 3, 5, 6, 12, 4, 7, 1, 11];

    const ui = render(
      () => {
        const step = atom(0);
        const keys = [[], initial, changed, [20, 21, 22]][step()];

        return (
          <section>
            <button type="button" onclick={() => step.update((n) => n + 1)}>
              next
            </button>
            <ul>
              {keys.map((id, index) => (
                <li key={id}>
                  <a onclick={() => clicked.push(`${id}:${index}`)}>{id}</a>
                </li>
              ))}
            </ul>
          </section>
        );
      },
      { ssr }
    );

    try {
      await ui.settled();
      await ui.click("button");
      const before = ui.queryAll("li");
      await ui.click("li:nth-child(10) a");
      await ui.click("button");
      const after = ui.queryAll("li");
      expect(after.map((node) => Number(node.textContent))).toEqual(changed);

      for (const [i, id] of changed.entries()) {
        if (id < before.length) {
          expect(after[i]).toBe(before[id]);
        }
      }

      await ui.click("li:nth-child(2) a");
      expect(clicked).toEqual(["9:9", "9:1"]);
      await ui.click("button");
      expect(after.every((node) => !node.isConnected)).toBe(true);
      expect(ui.queryAll("li").map((node) => node.textContent)).toEqual([
        "20",
        "21",
        "22",
      ]);
      expect(ui.errors).toEqual([]);
    } finally {
      ui.unmount();
    }
  });
}

test("a heterogeneous batch does not copy attributes or handlers from a sibling", async () => {
  const clicks: number[] = [];
  const ids = Array.from({ length: 15 }, (_, i) => i);

  const ui = render(() => {
    const show = atom(false);

    return (
      <div>
        <button type="button" onclick={() => show.set(true)}>
          show
        </button>
        <section>
          {show() &&
            ids.map((id) => (
              <a
                key={id}
                href={id === 8 ? "#other" : "#same"}
                onclick={() => clicks.push(id)}
              >
                {id === 10 ? <b>ten</b> : id}
              </a>
            ))}
        </section>
      </div>
    );
  });

  try {
    await ui.click("button");
    expect(ui.query("a:nth-child(9)")?.getAttribute("href")).toBe("#other");
    expect(ui.query("a b")?.textContent).toBe("ten");
    await ui.click("a:nth-child(6)");
    await ui.click("a:nth-child(9)");
    expect(clicks).toEqual([5, 8]);
  } finally {
    ui.unmount();
  }
});

test("static children still restore controlled fields and moved atom holes stay live", async () => {
  const field = <input value="fixed" />;

  const ui = render(() => {
    const swapped = atom(false);
    const left = atom("left");
    const right = atom("right");

    return (
      <div>
        <button type="button" onclick={() => swapped.set(true)}>
          swap
        </button>
        <button type="button" onclick={() => right.set("updated")}>
          edit
        </button>
        {field}
        <p>{swapped() ? [right, left] : [left, right]}</p>
      </div>
    );
  });

  try {
    await ui.settled();
    const input = ui.query<HTMLInputElement>("input");

    if (!input) {
      throw new Error("Missing field");
    }

    input.value = "typed";
    const [left, right] = ui.queryAll("p > span");
    await ui.click("button:first-child");
    expect(ui.queryAll("p > span")[0]).toBe(right);
    expect(ui.queryAll("p > span")[1]).toBe(left);
    expect(ui.query("input")).toBe(input);
    expect(input.value).toBe("fixed");
    expect(ui.query("p")?.textContent).toBe("rightleft");
    await ui.click("button:nth-child(2)");
    expect(ui.query("p")?.textContent).toBe("updatedleft");
  } finally {
    ui.unmount();
  }
});

test("moving an atom across an unkeyed input keeps its typed value both ways", async () => {
  const ui = render(() => {
    const first = atom(false);
    const label = atom("label");
    const field = <input />;

    return (
      <div>
        <button type="button" onclick={() => first.update((value) => !value)}>
          swap
        </button>
        <section>{first() ? [label, field] : [field, label]}</section>
      </div>
    );
  });

  try {
    await ui.settled();
    const [input] = ui.queryAll<HTMLInputElement>("input");
    input.value = "typed";
    await ui.click("button");
    expect(ui.query("section > :first-child")?.textContent).toBe("label");
    expect(ui.query("section > :last-child")).toBe(input);
    expect(input.value).toBe("typed");
    await ui.click("button");
    expect(ui.query("section > :first-child")).toBe(input);
    expect(ui.query("section > :last-child")?.textContent).toBe("label");
    expect(input.value).toBe("typed");
  } finally {
    ui.unmount();
  }
});

test("replacing a child with a direct input leaves their shared ref live", async () => {
  let current: Element | null = null;

  const save = (node: Element | null) => {
    current = node;
  };

  const Child = () => <input ref={save} />;

  const ui = render(() => {
    const direct = atom(false);

    return (
      <div>
        <button type="button" onclick={() => direct.set(true)}>
          {direct() ? "direct" : "child"}
        </button>
        {direct() ? <input ref={save} /> : <Child />}
      </div>
    );
  });

  try {
    await ui.settled();
    expect(current).not.toBeNull();
    expect(ui.query("input")).toBe(current);
    await ui.click("button");
    expect(ui.text()).toBe("direct");
    expect(current).not.toBeNull();
    expect(ui.query("input")).toBe(current);
  } finally {
    ui.unmount();
  }
});

const Counter = ({ label }: { label: string }) => {
  const count = atom(0);

  return (
    <button type="button" onclick={() => count.update((n) => n + 1)}>
      {label}:{count()}
    </button>
  );
};

test("preserved children still handle clicks after a parent rerender", async () => {
  const ui = render(() => {
    const tick = atom(0);

    return (
      <section>
        <button type="button" onclick={() => tick.set(1)}>
          tick {tick()}
        </button>
        <div data-morph-preserve="children">
          <Counter label="a" />
        </div>
      </section>
    );
  });

  try {
    await ui.settled();
    const counter = ui.query("section > div button");
    await ui.click("section > button");
    expect(ui.query("section > button")?.textContent).toBe("tick 1");
    expect(ui.query("section > div button")).toBe(counter);
    await ui.click("section > div button");
    expect(counter?.textContent).toBe("a:1");
  } finally {
    ui.unmount();
  }
});

test("keyed moves keep unkeyed inputs and component slots in render order", async () => {
  const ui = render(() => {
    const moved = atom(false);
    const key = <i key="marker" />;
    const inputs = [<input id="a" />, <input id="b" />];
    const counters = [<Counter label="a" />, <Counter label="b" />];

    return (
      <div>
        <button type="button" onclick={() => moved.set(true)}>
          move
        </button>
        <section>{moved() ? [key, ...inputs] : [...inputs, key]}</section>
        <aside>{moved() ? [key, ...counters] : counters}</aside>
      </div>
    );
  });

  try {
    await ui.settled();
    await ui.click("aside button");
    const first = ui.query("aside button");
    const inputs = ui.queryAll<HTMLInputElement>("input");
    inputs[0].value = "first";
    inputs[1].value = "second";
    await ui.click("div > button");
    expect(ui.query("aside button")).toBe(first);
    expect(ui.query("aside")?.textContent).toBe("a:1b:0");
    expect(
      ui.queryAll<HTMLInputElement>("input").map((el) => el.value)
    ).toEqual(["first", "second"]);
  } finally {
    ui.unmount();
  }
});

test("controlled contenteditable keeps unchanged markup and restores edited text", async () => {
  const ui = render(() => {
    const tick = atom(0);

    return (
      <div>
        <button type="button" onclick={() => tick.update((n) => n + 1)}>
          tick {tick()}
        </button>
        <div contenteditable="true">
          <b>hello</b>
        </div>
      </div>
    );
  });

  try {
    await ui.settled();
    const [bold] = ui.queryAll("b");
    await ui.click("button");
    expect(ui.query("button")?.textContent).toBe("tick 1");
    expect(ui.query("[contenteditable] b")).toBe(bold);
    bold.textContent = "edited";
    await ui.click("button");
    expect(ui.query("[contenteditable]")?.innerHTML).toBe("<b>hello</b>");
  } finally {
    ui.unmount();
  }
});

test("rerenders restore controlled DOM state but preserve an uncontrolled disclosure", async () => {
  const ui = render(() => {
    const tick = atom(0);

    return (
      <div>
        <button type="button" onclick={() => tick.set(1)}>
          tick
        </button>
        <button type="button" disabled={false}>
          controlled
        </button>
        <button type="button" disabled={false} data-morph-preserve="disabled">
          preserved
        </button>
        <div contenteditable="true">fixed</div>
        <details open />
        <details />
        <textarea>hello {tick()}</textarea>
        <select multiple value="a">
          <option value="a">a</option>
          <option value="b">b</option>
        </select>
      </div>
    );
  });

  try {
    await ui.settled();
    const [, reset, preserved] = ui.queryAll<HTMLButtonElement>("button");
    const [controlled, free] = ui.queryAll<HTMLDetailsElement>("details");
    const editor = ui.query("[contenteditable]");
    const box = ui.query<HTMLTextAreaElement>("textarea");
    const options = ui.queryAll<HTMLOptionElement>("option");

    if (!editor || !box) {
      throw new Error("Missing editor");
    }

    reset.disabled = true;
    preserved.disabled = true;
    editor.replaceChildren("edited", document.createElement("br"));
    controlled.open = false;
    free.open = true;
    box.value = "edited";
    options[1].selected = true;
    await ui.click("button");
    expect(reset.disabled).toBe(false);
    expect(preserved.disabled).toBe(true);
    expect(editor.innerHTML).toBe("fixed");
    expect(controlled.open).toBe(true);
    expect(free.open).toBe(true);
    expect(box.value).toBe("hello 1");
    expect(options.map((option) => option.selected)).toEqual([true, false]);
  } finally {
    ui.unmount();
  }
});

test("moving an atom into an editable sibling keeps the live host and subscription", async () => {
  const ui = render(() => {
    const inside = atom(false);
    const label = atom("before");
    const editor = <div contenteditable="true">{inside() ? label : null}</div>;

    return (
      <section>
        <button type="button" onclick={() => inside.set(true)}>
          move
        </button>
        <button type="button" onclick={() => label.set("after")}>
          edit
        </button>
        {inside() ? [editor] : [editor, label]}
      </section>
    );
  });

  try {
    await ui.settled();
    const host = ui.query("section > span");
    expect(host?.textContent).toBe("before");
    await ui.click("button:first-child");
    expect(ui.query("[contenteditable] > span")).toBe(host);
    await ui.click("button:nth-child(2)");
    expect(ui.query("[contenteditable]")?.textContent).toBe("after");
    expect(ui.errors).toEqual([]);
  } finally {
    ui.unmount();
  }
});

test("a rejected URL clears the previous link and empty raw output keeps its position", async () => {
  const props = { href: "#ok" };

  const ui = render(() => {
    const changed = atom(false);

    if (changed()) {
      props.href = ["java", "script:bad()"].join("");
    }

    return (
      <div>
        <button type="button" onclick={() => changed.set(true)}>
          change
        </button>
        {unsafe(changed() ? "<b>before</b>" : "")}
        {h("a", props, "after")}
      </div>
    );
  });

  try {
    await ui.settled();
    const link = ui.query("a");
    expect(link?.getAttribute("href")).toBe("#ok");
    await ui.click("button");
    expect(ui.query("a")).toBe(link);
    expect(link?.hasAttribute("href")).toBe(false);
    expect(ui.text()).toBe("changebeforeafter");
  } finally {
    ui.unmount();
  }
});

test("removing preserve children restores edited text and empty slots", async () => {
  const ui = render(() => {
    const tick = atom(0);

    return (
      <div>
        <button type="button" onclick={() => tick.update((n) => n + 1)}>
          tick
        </button>
        <section>
          <b>original</b>
          <i>{tick() < 0 ? "shown" : null}</i>
        </section>
      </div>
    );
  });

  try {
    await ui.settled();
    const section = ui.query("section");
    const bold = ui.query("b");
    const italic = ui.query("i");

    if (!section || !bold || !italic) {
      throw new Error("Missing preserved nodes");
    }

    section.dataset.morphPreserve = "children";
    bold.textContent = "edited";
    italic.textContent = "stray";
    await ui.click("button");
    expect(bold.textContent).toBe("edited");
    expect(italic.textContent).toBe("stray");

    delete section.dataset.morphPreserve;
    await ui.click("button");
    expect(ui.query("b")).toBe(bold);
    expect(ui.query("i")).toBe(italic);
    expect(bold.textContent).toBe("original");
    expect(italic.textContent).toBe("");
  } finally {
    ui.unmount();
  }
});

test("textarea child text replaces a previous value default", async () => {
  const ui = render(() => {
    const child = atom(false);

    return (
      <div>
        <button type="button" onclick={() => child.set(true)}>
          child
        </button>
        {child() ? <textarea>new</textarea> : <textarea value="old" />}
      </div>
    );
  });

  try {
    await ui.settled();
    const box = ui.query<HTMLTextAreaElement>("textarea");

    if (!box) {
      throw new Error("Missing textarea");
    }

    expect(box.value).toBe("old");
    await ui.click("button");
    expect(ui.query("textarea")).toBe(box);
    expect(box.value).toBe("new");
    expect(box.textContent).toBe("new");
  } finally {
    ui.unmount();
  }
});

test("an empty uncontrolled textarea keeps edits but drops the previous default before child text", async () => {
  const fields = [
    <textarea value="old" />,
    <textarea />,
    <textarea>new</textarea>,
  ];

  const ui = render(() => {
    const step = atom(0);

    return (
      <div>
        <button type="button" onclick={() => step.update((n) => n + 1)}>
          next
        </button>
        {fields[step()]}
      </div>
    );
  });

  try {
    await ui.settled();
    const box = ui.query<HTMLTextAreaElement>("textarea");

    if (!box) {
      throw new Error("Missing textarea");
    }

    expect(box.value).toBe("old");
    box.value = "edited";
    await ui.click("button");
    expect(ui.query("textarea")).toBe(box);
    expect(box.value).toBe("edited");
    expect(box.defaultValue).toBe("");

    await ui.click("button");
    expect(ui.query("textarea")).toBe(box);
    expect(box.value).toBe("new");
    expect(box.defaultValue).toBe("new");
    expect(box.textContent).toBe("new");
  } finally {
    ui.unmount();
  }
});

test("explicit and atom-bound textarea values beat fallback children", async () => {
  const ui = render(() => {
    const step = atom(0);
    const bound = atom("first");

    return (
      <div>
        <button
          type="button"
          onclick={() => {
            step.update((n) => n + 1);
            bound.set("second");
          }}
        >
          change
        </button>
        <textarea id="explicit" value={step() === 0 ? "a" : "b"}>
          fallback
        </textarea>
        <textarea id="bound" value={bound}>
          bound fallback
        </textarea>
      </div>
    );
  });

  try {
    await ui.settled();
    const explicit = ui.query<HTMLTextAreaElement>("#explicit");
    const bound = ui.query<HTMLTextAreaElement>("#bound");

    if (!explicit || !bound) {
      throw new Error("Missing textareas");
    }

    expect(explicit.value).toBe("a");
    expect(bound.value).toBe("first");
    await ui.click("button");
    expect(ui.query("#explicit")).toBe(explicit);
    expect(ui.query("#bound")).toBe(bound);
    expect(explicit.value).toBe("b");
    expect(bound.value).toBe("second");
  } finally {
    ui.unmount();
  }
});
