// Part attributes provider and beta.25 primitive behavior tests.
import { describe, expect, test } from "bun:test";

import { definePrimitive } from "@ui-sdk/core";
import { button } from "@ui-sdk/core/button";
import { calendar } from "@ui-sdk/core/calendar";
import { createDialogController, dialog } from "@ui-sdk/core/dialog";
import { tabs } from "@ui-sdk/core/tabs";
import { atom, renderToString } from "ilha";
import type { JSX } from "ilha/jsx-runtime";
import { render } from "ilha/test";
import type { TestUi } from "ilha/test";

import { Button } from "./button.tsx";
import {
  Calendar,
  CalendarGrid,
  CalendarWeekdays,
  CalendarWeeks,
} from "./calendar.tsx";
import { Dialog, DialogContent, DialogTrigger } from "./dialog.tsx";
import {
  createParts,
  PartAttributesProvider,
  sharesProps,
  useAround,
  usePart,
  usePrimitive,
} from "./primitive.ts";
import type { PartAttributes, PartProps } from "./primitive.ts";
import { Tabs, TabsList, TabsPanel, TabsTab } from "./tabs.tsx";

const theme: Record<string, string> = {
  root: "tabs",
  list: "tabs-list",
  tab: "tabs-tab",
  panel: "tabs-panel",
};

const themeAttributes: PartAttributes<typeof tabs> = (slot, props) => ({
  ...props,
  class: props.class ? `${theme[slot]} ${String(props.class)}` : theme[slot],
});

const view = (inside?: () => JSX.Element) => (
  <Tabs defaultValue="one">
    <TabsList>
      <TabsTab value="one" class="mine">
        One
      </TabsTab>
    </TabsList>
    <TabsPanel value="one">{inside ? inside() : "Panel"}</TabsPanel>
  </Tabs>
);

const classOf = (ui: TestUi, slot: string) =>
  ui.query(`[data-slot="${slot}"]`)?.getAttribute("class");

describe("PartAttributesProvider", () => {
  test("every part of the primitive gets the props of its slot, the root too", async () => {
    const ui = render(() => (
      <PartAttributesProvider
        primitive={tabs}
        attributes={(slot) => ({ class: theme[slot] })}
      >
        {view()}
      </PartAttributesProvider>
    ));

    await ui.settled();
    expect(classOf(ui, "tabs")).toBe("tabs");
    expect(classOf(ui, "tabs-list")).toBe("tabs-list");
    expect(classOf(ui, "tabs-panel")).toBe("tabs-panel");
    ui.unmount();
  });

  test("the function gets the props a part was given, to merge them", async () => {
    const ui = render(() => (
      <PartAttributesProvider primitive={tabs} attributes={themeAttributes}>
        {view()}
      </PartAttributesProvider>
    ));

    await ui.settled();
    expect(classOf(ui, "tabs-tab")).toBe("tabs-tab mine");
    ui.unmount();
  });

  test("a part keeps its children, and the parts of another primitive are left alone", async () => {
    const seen: Record<string, unknown>[] = [];
    const ui = render(() => (
      <PartAttributesProvider
        primitive={tabs}
        attributes={(_slot, props) => {
          seen.push(props);

          return { class: "themed", children: "replaced" };
        }}
      >
        {view(() => (
          <Button>Save</Button>
        ))}
      </PartAttributesProvider>
    ));

    await ui.settled();
    expect(classOf(ui, "tabs-panel")).toBe("themed");
    expect(classOf(ui, "button")).toBe(null);
    expect(ui.text()).toContain("Save");
    expect(ui.text()).not.toContain("replaced");
    expect(seen.every((props) => !("children" in props))).toBe(true);
    ui.unmount();
  });

  test("the nearest provider wins", async () => {
    const ui = render(() => (
      <PartAttributesProvider
        primitive={tabs}
        attributes={() => ({ class: "outer" })}
      >
        <PartAttributesProvider
          primitive={button}
          attributes={() => ({ class: "outer-button" })}
        >
          <PartAttributesProvider
            primitive={tabs}
            attributes={() => ({ class: "inner" })}
          >
            {view()}
          </PartAttributesProvider>
          <Button>Save</Button>
        </PartAttributesProvider>
      </PartAttributesProvider>
    ));

    await ui.settled();
    expect(classOf(ui, "tabs-list")).toBe("inner");
    expect(classOf(ui, "button")).toBe("outer-button");
    ui.unmount();
  });

  test("a part updates when what the function reads changes", async () => {
    let setSize!: (next: string) => void;

    const ui = render(() => {
      const size = atom("sm");
      setSize = (next) => size.set(next);

      return (
        <PartAttributesProvider
          primitive={tabs}
          attributes={(_slot, props) => ({
            ...props,
            "data-size": size(),
          })}
        >
          {view()}
        </PartAttributesProvider>
      );
    });

    await ui.settled();
    const list = ui.query<HTMLElement>('[data-slot="tabs-list"]');
    expect(list?.dataset.size).toBe("sm");

    setSize("lg");
    await ui.settled();
    expect(ui.query<HTMLElement>('[data-slot="tabs-list"]')?.dataset.size).toBe(
      "lg"
    );
    ui.unmount();
  });

  test("a class given as a function of state reaches the function resolved", async () => {
    const ui = render(() => (
      <PartAttributesProvider
        primitive={tabs}
        attributes={(slot, props) => ({
          ...props,
          class: [theme[slot], props.class],
        })}
      >
        <Tabs defaultValue="one">
          <TabsList>
            <TabsTab
              value="one"
              class={(state) => (state.selected ? "on" : "off")}
            >
              One
            </TabsTab>
            <TabsTab
              value="two"
              class={(state) => (state.selected ? "on" : "off")}
            >
              Two
            </TabsTab>
          </TabsList>
        </Tabs>
      </PartAttributesProvider>
    ));

    await ui.settled();
    const [one, two] = [...ui.queryAll<HTMLElement>('[data-slot="tabs-tab"]')];
    expect(one?.getAttribute("class")).toBe("tabs-tab on");
    expect(two?.getAttribute("class")).toBe("tabs-tab off");
    ui.unmount();
  });

  test("a style given as a function of state reaches the function resolved", async () => {
    const ui = render(() => (
      <PartAttributesProvider
        primitive={tabs}
        attributes={(slot, props) => ({
          ...props,
          "data-themed": slot,
          style: {
            ...(typeof props.style === "object" ? props.style : undefined),
            fontWeight: "bold",
          },
        })}
      >
        <Tabs defaultValue="one">
          <TabsList>
            <TabsTab
              value="one"
              style={(state) => ({ color: state.selected ? "blue" : "black" })}
            >
              One
            </TabsTab>
          </TabsList>
        </Tabs>
      </PartAttributesProvider>
    ));

    await ui.settled();
    const tab = ui.query<HTMLElement>('[data-slot="tabs-tab"]');
    expect(tab?.dataset.themed).toBe("tab");
    expect(tab?.style.getPropertyValue("color")).toBe("blue");
    expect(tab?.style.getPropertyValue("font-weight")).toBe("bold");
    ui.unmount();
  });

  test("the rows a calendar writes itself get theirs too", async () => {
    const ui = render(() => (
      <PartAttributesProvider
        primitive={calendar}
        attributes={(slot, props) => ({ ...props, "data-themed": slot })}
      >
        <Calendar defaultMonth="2026-10">
          <CalendarGrid>
            <CalendarWeekdays />
            <CalendarWeeks />
          </CalendarGrid>
        </Calendar>
      </PartAttributesProvider>
    ));

    await ui.settled();
    expect(ui.query<HTMLElement>("thead tr")?.dataset.themed).toBe("weekdays");
    expect(ui.query<HTMLElement>("tbody tr")?.dataset.themed).toBe("week");
    ui.unmount();
  });

  test("the function never gets a class that is still a function", async () => {
    const seen: unknown[] = [];
    const ui = render(() => (
      <PartAttributesProvider
        primitive={tabs}
        attributes={(slot, props) => {
          if (slot === "tab") {
            seen.push(props.class);
          }

          return { ...props, class: [theme[slot], props.class] };
        }}
      >
        <Tabs defaultValue="one">
          <TabsList>
            <TabsTab
              value="one"
              class={(state) => (state.selected ? undefined : "off")}
            >
              One
            </TabsTab>
          </TabsList>
        </Tabs>
      </PartAttributesProvider>
    ));

    await ui.settled();
    expect(classOf(ui, "tabs-tab")).toBe("tabs-tab");
    expect(seen.some((value) => typeof value === "function")).toBe(false);
    ui.unmount();
  });

  test("a provider inside the root reaches the rows a calendar writes itself", async () => {
    const ui = render(() => (
      <Calendar defaultMonth="2026-10">
        <CalendarGrid>
          <PartAttributesProvider
            primitive={calendar}
            attributes={(slot, props) => ({ ...props, "data-themed": slot })}
          >
            <CalendarWeekdays />
            <CalendarWeeks />
          </PartAttributesProvider>
        </CalendarGrid>
      </Calendar>
    ));

    await ui.settled();
    expect(ui.query<HTMLElement>("thead tr")?.dataset.themed).toBe("weekdays");
    expect(ui.query<HTMLElement>("tbody tr")?.dataset.themed).toBe("week");
    ui.unmount();
  });

  test("a trigger outside the provider takes what the provider around its root gives", async () => {
    const controller = createDialogController();

    const ui = render(() => (
      <>
        <PartAttributesProvider
          primitive={dialog}
          attributes={(slot, props) => ({
            ...props,
            class: [`themed-${slot}`, props.class],
          })}
        >
          <Dialog controller={controller}>
            <DialogContent>Content</DialogContent>
          </Dialog>
        </PartAttributesProvider>
        <DialogTrigger controller={controller} class="mine">
          Open
        </DialogTrigger>
      </>
    ));

    await ui.settled();
    expect(ui.query("button")?.getAttribute("class")).toBe(
      "themed-trigger mine"
    );
    ui.unmount();
  });

  test("an earlier trigger connects to a later island and loses its theme on disposal", async () => {
    const controller = createDialogController();
    const trigger = render(() => (
      <DialogTrigger controller={controller}>Open</DialogTrigger>
    ));

    await trigger.settled();
    expect(trigger.query("button")?.hasAttribute("aria-haspopup")).toBe(false);
    const root = render(() => (
      <PartAttributesProvider
        primitive={dialog}
        attributes={() => ({ class: "connected" })}
      >
        <Dialog controller={controller}>
          <DialogContent>Details</DialogContent>
        </Dialog>
      </PartAttributesProvider>
    ));

    try {
      await root.settled();
      await trigger.settled();
      expect(trigger.query("button")?.className).toBe("connected");
      await trigger.click("button");
      await root.settled();
      expect(root.text()).toContain("Details");
    } finally {
      root.unmount();
    }
    await trigger.settled();
    expect(trigger.query("button")?.hasAttribute("aria-haspopup")).toBe(false);
    expect(trigger.query("button")?.className).toBe("");
    trigger.unmount();
  });

  test("a function that returns only a class keeps a part's ref and render", async () => {
    let list: HTMLElement | undefined;

    const ui = render(() => (
      <PartAttributesProvider
        primitive={tabs}
        attributes={(slot) => ({ class: theme[slot] })}
      >
        <Tabs defaultValue="one">
          <TabsList
            ref={(el: HTMLElement | null) => {
              if (el !== null) {
                list = el;
              }
            }}
            render={(props) => <section {...props} />}
          >
            <TabsTab value="one">One</TabsTab>
          </TabsList>
        </Tabs>
      </PartAttributesProvider>
    ));

    await ui.settled();
    const el = ui.query<HTMLElement>('[data-slot="tabs-list"]');
    expect(el?.localName).toBe("section");
    expect(el?.getAttribute("class")).toBe("tabs-list");
    expect(el).toBe(list ?? null);
    ui.unmount();
  });

  test("a provider gives parts across server rendering and keeps children", async () => {
    const html = await renderToString(() => (
      <PartAttributesProvider primitive={tabs} attributes={themeAttributes}>
        <Tabs defaultValue="one">
          <TabsList>
            <TabsTab value="one" class="mine">
              One
            </TabsTab>
          </TabsList>
          <TabsPanel value="one">
            <Button>Save</Button>
          </TabsPanel>
        </Tabs>
      </PartAttributesProvider>
    ));

    expect(html).toContain('class="tabs"');
    expect(html).toContain('class="tabs-list"');
    expect(html).toContain('class="tabs-tab mine"');
    expect(html).toContain('class="tabs-panel"');
    expect(html).toContain("Save");
    expect(html).toContain("One");
    expect(
      html.match(/<button[^>]*data-slot="button"[^>]*>/u)?.[0] ?? ""
    ).not.toContain("tabs");
  });
});

// A primitive whose only props are internal; `sharesProps` marks the item
// part as providing its props to nested parts, like Select's lazy item owner.
const shared = definePrimitive({
  name: "shared",
  options: {},
  state: () => ({}),
  api: () => ({}),
  slots: (slot) => ({
    root: slot({}),
    item: slot<{ label: string }>({ props: { label: "string" } }),
  }),
});

sharesProps(shared, "item");

const sharedParts = createParts(shared, { root: "div", item: "div" });

function AroundLabel() {
  const around = useAround(shared, "item");

  return <span data-around={String(around?.().label)}>around</span>;
}

test("sharesProps lets a nested part read the props of the slot around it", async () => {
  const ui = render(() => (
    <sharedParts.Root>
      <sharedParts.Item label="Hello">
        <AroundLabel />
      </sharedParts.Item>
    </sharedParts.Root>
  ));

  await ui.settled();
  expect(ui.query<HTMLElement>("[data-around]")?.dataset.around).toBe("Hello");
  ui.unmount();
});

// A primitive with a core-made label reference and author-owned attributes.
const madeLabel = definePrimitive({
  name: "made-label",
  options: {},
  state: () => ({}),
  api: () => ({}),
  slots: (slot) => ({
    root: slot({
      attrs: () => ({
        "aria-labelledby": "ui-sdk-made-label",
        "aria-label": "Part label",
        "aria-roledescription": "Part role",
        "aria-valuetext": "Part value",
      }),
    }),
  }),
});

function MadeLabel(props: PartProps<"div">) {
  const handle = usePrimitive(madeLabel, () => ({}));

  return usePart(handle, "root", undefined, props, "div");
}

describe("author attributes", () => {
  test("an author's aria-label replaces a made label reference, while a blank one keeps it", async () => {
    const ui = render(() => (
      <div>
        <MadeLabel data-test="default" />
        <MadeLabel data-test="labelled" aria-label="Mine" />
        <MadeLabel data-test="blank" aria-label=" " />
        <MadeLabel data-test="empty" aria-label="" />
        <MadeLabel data-test="reference" aria-labelledby="mine" />
        <MadeLabel
          data-test="described"
          aria-roledescription="Mine role"
          aria-valuetext="Mine value"
        />
      </div>
    ));

    await ui.settled();

    const defaulted = ui.query('[data-test="default"]');
    expect(defaulted?.getAttribute("aria-label")).toBe("Part label");
    expect(defaulted?.getAttribute("aria-labelledby")).toBe(
      "ui-sdk-made-label"
    );
    expect(defaulted?.getAttribute("aria-roledescription")).toBe("Part role");
    expect(defaulted?.getAttribute("aria-valuetext")).toBe("Part value");

    const labelled = ui.query('[data-test="labelled"]');
    expect(labelled?.getAttribute("aria-label")).toBe("Mine");
    expect(labelled?.getAttribute("aria-labelledby")).toBe(null);

    for (const blank of ["blank", "empty"]) {
      const element = ui.query(`[data-test="${blank}"]`);
      expect(element?.getAttribute("aria-labelledby")).toBe(
        "ui-sdk-made-label"
      );
    }

    expect(ui.query('[data-test="blank"]')?.getAttribute("aria-label")).toBe(
      " "
    );
    expect(ui.query('[data-test="empty"]')?.getAttribute("aria-label")).toBe(
      ""
    );

    expect(
      ui.query('[data-test="reference"]')?.getAttribute("aria-labelledby")
    ).toBe("mine");

    const described = ui.query('[data-test="described"]');
    expect(described?.getAttribute("aria-roledescription")).toBe("Mine role");
    expect(described?.getAttribute("aria-valuetext")).toBe("Mine value");
    ui.unmount();
  });
});
