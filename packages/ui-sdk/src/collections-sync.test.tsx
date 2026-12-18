// Collections-sync tests: behavior parity with `@ui-sdk/solid` through beta.25
// for the list/menu/tree slice (menu, menubar, select, combobox, listbox,
// autocomplete, command, trigger-menu, form-inputs, list-text, tree,
// async-options). Each describe maps to an upstream commit in the sync batch.
import { describe, expect, test } from "bun:test";

import { renderToString, atom } from "ilha";
import type { JSX } from "ilha/jsx-runtime";
import { render } from "ilha/test";

import {
  Autocomplete,
  AutocompleteContent,
  AutocompleteInput,
  AutocompleteItem,
  AutocompleteList,
} from "./autocomplete.tsx";
import type { AutocompleteValueChangeDetails } from "./autocomplete.tsx";
import {
  Combobox,
  ComboboxArrow,
  ComboboxChip,
  ComboboxChipRemove,
  ComboboxChips,
  ComboboxClear,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxItemText,
  ComboboxLabel,
  ComboboxList,
  ComboboxSelectAll,
  ComboboxStatus,
  ComboboxTrigger,
  ComboboxValue,
} from "./combobox.tsx";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./command.tsx";
import { Listbox, ListboxItem } from "./listbox.tsx";
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuItem,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "./menu.tsx";
import {
  Select,
  SelectArrow,
  SelectClear,
  SelectContent,
  SelectEmpty,
  SelectGroup,
  SelectInput,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectList,
  SelectScrollDownArrow,
  SelectScrollUpArrow,
  SelectSelectAll,
  SelectStatus,
  SelectTrigger,
  SelectValue,
} from "./select.tsx";
import {
  Tree,
  TreeGroup,
  TreeItem,
  TreeItemIndicator,
  TreeItemLabel,
} from "./tree.tsx";
import { TriggerMenu, TriggerMenuInput } from "./trigger-menu.tsx";

describe("menu unnamed radio group (f8f33019)", () => {
  test("an unnamed group keeps its choice after the menu closes", async () => {
    let setOpen!: (open: boolean) => void;

    const ui = render(() => {
      const open = atom(true);
      setOpen = (next: boolean) => open.set(next);

      return (
        <Menu open={open()} onOpenChange={(next: boolean) => open.set(next)}>
          <MenuContent>
            <MenuRadioGroup defaultValue="light">
              <MenuRadioItem value="light">Light</MenuRadioItem>
              <MenuRadioItem value="dark">Dark</MenuRadioItem>
            </MenuRadioGroup>
          </MenuContent>
        </Menu>
      );
    });

    await ui.settled();

    const dark = () =>
      ui
        .queryAll('[role="menuitemradio"]')
        .find((item) => item.textContent === "Dark");

    dark()?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await ui.settled();
    expect(dark()?.getAttribute("aria-checked")).toBe("true");
    setOpen(false);
    await ui.settled();
    expect(ui.queryAll('[role="menuitemradio"]').length).toBe(0);
    setOpen(true);
    await ui.settled();

    const reopened = ui
      .queryAll('[role="menuitemradio"]')
      .find((item) => item.textContent === "Dark");

    expect(reopened?.getAttribute("aria-checked")).toBe("true");
    ui.unmount();
  });

  test("the internal flag stays off the element", async () => {
    const ui = render(() => (
      <Menu defaultOpen>
        <MenuContent>
          <MenuRadioGroup defaultValue="light">
            <MenuRadioItem value="light">Light</MenuRadioItem>
          </MenuRadioGroup>
        </MenuContent>
      </Menu>
    ));

    await ui.settled();
    expect(ui.query("[unnamed]")).toBe(null);
    expect(ui.html()).not.toContain("unnamed");
    ui.unmount();
  });
});

describe("menu controlled checkbox indicator (84693d9d)", () => {
  test("a controlled checkbox item's indicator stays in step", async () => {
    let setOn!: (on: boolean) => void;

    const ui = render(() => {
      const on = atom(true);
      setOn = (next: boolean) => on.set(next);

      return (
        <Menu defaultOpen>
          <MenuContent>
            <MenuCheckboxItem value="minimap" checked={on()}>
              Minimap
              <MenuItemIndicator keepMounted>✓</MenuItemIndicator>
            </MenuCheckboxItem>
          </MenuContent>
        </Menu>
      );
    });

    await ui.settled();

    const indicator = () =>
      ui.query<HTMLElement>('[data-slot="menu-item-indicator"]');

    expect(indicator()?.dataset.checked !== undefined).toBe(true);
    setOn(false);
    await ui.settled();
    expect(indicator()?.dataset.checked !== undefined).toBe(false);
    expect(indicator()?.dataset.unchecked !== undefined).toBe(true);
    setOn(true);
    await ui.settled();
    expect(indicator()?.dataset.checked !== undefined).toBe(true);
    ui.unmount();
  });
});

describe("listbox virtualFocus (bf17e93d)", () => {
  test("the list is the tab stop and keeps focus on press", async () => {
    const seen: (string | string[] | null)[] = [];

    const ui = render(() => (
      <Listbox
        virtualFocus
        defaultValue="a"
        onValueChange={(value: string | string[] | null) => {
          seen.push(value);
        }}
      >
        <ListboxItem value="a">Alpha</ListboxItem>
        <ListboxItem value="b">Beta</ListboxItem>
      </Listbox>
    ));

    await ui.settled();
    const root = ui.query('[role="listbox"]');
    expect(root?.getAttribute("tabindex")).toBe("0");
    expect(
      ui
        .queryAll('[role="option"]')
        .map((item) => item.getAttribute("tabindex"))
    ).toEqual(["-1", "-1"]);
    // A press highlights virtually: focus stays on the list, and the
    // option leaves the tab order even when chosen.
    ui.queryAll('[role="option"]')[1]?.dispatchEvent(
      new MouseEvent("click", { bubbles: true })
    );
    await ui.settled();
    expect(document.activeElement).toBe(root);
    expect(seen.at(-1)).toBe("b");
    expect(
      ui
        .queryAll('[role="option"]')
        .map((item) => item.getAttribute("tabindex"))
    ).toEqual(["-1", "-1"]);
    ui.unmount();
  });

  test("without it, focus moves onto the options", async () => {
    const ui = render(() => (
      <Listbox defaultValue="a">
        <ListboxItem value="a">Alpha</ListboxItem>
        <ListboxItem value="b">Beta</ListboxItem>
      </Listbox>
    ));

    await ui.settled();
    expect(ui.query('[role="listbox"]')?.getAttribute("tabindex")).toBe("-1");
    expect(
      ui
        .queryAll('[role="option"]')
        .map((item) => item.getAttribute("tabindex"))
    ).toEqual(["0", "-1"]);
    expect(
      ui.query('[role="listbox"]')?.hasAttribute("aria-activedescendant")
    ).toBe(false);
    ui.unmount();
  });
});

describe("form hidden field (7e5834f6)", () => {
  test("a select renders its value in a textarea, not an input", async () => {
    const ui = render(() => (
      <Select name="plan" defaultValue="pro" items={["pro", "team"]}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="pro">Pro</SelectItem>
        </SelectContent>
      </Select>
    ));

    await ui.settled();
    const area = ui.query('textarea[name="plan"]');
    expect(area !== null).toBe(true);
    expect(area?.textContent).toBe("pro");
    expect(ui.query('input[name="plan"]')).toBe(null);
    ui.unmount();
  });

  test("a combobox renders its value in a textarea", async () => {
    const ui = render(() => (
      <Combobox
        name="city"
        defaultValue="sfo"
        items={[{ value: "sfo", label: "San Francisco" }]}
      >
        <ComboboxInput aria-label="City" />
      </Combobox>
    ));

    await ui.settled();
    const area = ui.query('textarea[name="city"]');
    expect(area !== null).toBe(true);
    expect(ui.query('input[name="city"]')).toBe(null);
    ui.unmount();
  });

  test("a listbox renders its value in a textarea", async () => {
    const ui = render(() => (
      <Listbox name="letter" defaultValue="a">
        <ListboxItem value="a">Alpha</ListboxItem>
        <ListboxItem value="b">Beta</ListboxItem>
      </Listbox>
    ));

    await ui.settled();
    const area = ui.query('textarea[name="letter"]');
    expect(area !== null).toBe(true);
    expect(area?.textContent).toBe("a");
    expect(ui.query('input[name="letter"]')).toBe(null);
    ui.unmount();
  });

  test("several values render one hidden input each", async () => {
    const ui = render(() => (
      <Select
        name="plan"
        multiple
        defaultValue={["pro", "team"]}
        items={["pro", "team", "free"]}
      >
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="pro">Pro</SelectItem>
          <SelectItem value="team">Team</SelectItem>
        </SelectContent>
      </Select>
    ));

    await ui.settled();
    const hidden = ui.queryAll('input[type="hidden"]');
    expect(
      hidden.map((input) => input.getAttribute("value")).toSorted()
    ).toEqual(["pro", "team"]);
    ui.unmount();
  });
});

describe("autocomplete pick details (43ee5427)", () => {
  const items = [
    { value: "site-1", label: "Example" },
    { value: "site-2", label: "Example" },
  ];

  test("a pick says which suggestion it was, though two share a label", async () => {
    const seen: { value: string; details: AutocompleteValueChangeDetails }[] =
      [];

    const ui = render(() => (
      <Autocomplete
        items={items}
        defaultOpen
        onValueChange={(
          value: string,
          details: AutocompleteValueChangeDetails
        ) => {
          seen.push({ value, details });
        }}
      >
        <AutocompleteInput aria-label="Search" />
        <AutocompleteContent>
          <AutocompleteList />
        </AutocompleteContent>
      </Autocomplete>
    ));

    await ui.settled();
    await ui.input('input[aria-label="Search"]', "ex");
    await ui.settled();
    expect(seen.length > 0).toBe(true);
    expect(seen.at(-1)?.details.item).toBe(undefined);
    const options = ui.queryAll('[role="option"]');
    expect(options.length).toBe(2);
    options[1]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await ui.settled();
    const last = seen.at(-1);
    expect(last?.value).toBe("Example");
    expect(last?.details.reason).toBe("item-press");
    expect(last?.details.item).toEqual({ value: "site-2", label: "Example" });
    ui.unmount();
  });
});

describe("combobox chips (port fix)", () => {
  test("a chip remove button drops its value without throwing", async () => {
    const seen: string[][] = [];

    const ui = render(() => (
      <Combobox
        multiple
        defaultValue={["dream-pop"]}
        onValueChange={(value: string | string[] | null) => {
          if (Array.isArray(value)) {
            seen.push(value);
          } else if (value === null) {
            seen.push([]);
          } else {
            seen.push([value]);
          }
        }}
      >
        <ComboboxInput aria-label="Genres" />
        <ComboboxChips>
          <ComboboxChip value="dream-pop">
            dream-pop
            <ComboboxChipRemove aria-label="Remove dream-pop" />
          </ComboboxChip>
        </ComboboxChips>
      </Combobox>
    ));

    await ui.settled();
    expect(ui.queryAll('[data-slot="combobox-chip"]').length).toBe(1);
    ui.query('[data-slot="combobox-chip-remove"]')?.dispatchEvent(
      new MouseEvent("click", { bubbles: true })
    );
    await ui.settled();
    expect(seen.length > 0).toBe(true);
    expect(seen.at(-1)).toEqual([]);
    ui.unmount();
  });
});

const dataSelectWithUserContent = () => (
  <Select items={["new", "open"]} defaultOpen>
    <SelectTrigger>File</SelectTrigger>
    <SelectContent>
      <SelectItem value="new">New</SelectItem>
    </SelectContent>
  </Select>
);

const dataMenuWithUserContent = () => (
  <Menu items={["new", "open"]} defaultOpen>
    <MenuTrigger>File</MenuTrigger>
    <MenuContent>
      <MenuItem value="new">New</MenuItem>
    </MenuContent>
  </Menu>
);

const dataComboboxWithUserContent = () => (
  <Combobox items={["new", "open"]} defaultOpen>
    <ComboboxInput aria-label="Command" />
    <ComboboxContent>
      <ComboboxItem value="new">New</ComboboxItem>
    </ComboboxContent>
  </Combobox>
);

const dataAutocompleteWithUserContent = () => (
  <Autocomplete items={["new", "open"]} defaultOpen>
    <AutocompleteInput aria-label="Search" />
    <AutocompleteContent>
      <AutocompleteItem value="new">New</AutocompleteItem>
    </AutocompleteContent>
  </Autocomplete>
);

const dataCommandWithUserList = () => (
  <Command items={["apple", "cherry"]}>
    <CommandInput aria-label="Search" />
    <CommandList />
  </Command>
);

const dataCommandWithoutUserList = () => (
  <Command items={["apple", "cherry"]}>
    <CommandInput aria-label="Search" />
  </Command>
);

const closedTriggerMenu = () => (
  <TriggerMenu
    triggers={[{ char: "@", items: [{ value: "ada", label: "Ada" }] }]}
  >
    <TriggerMenuInput aria-label="Mention" />
  </TriggerMenu>
);

describe("own content renders once (5132798d)", () => {
  test("a data select with user content renders one list", async () => {
    const ui = render(dataSelectWithUserContent);
    await ui.settled();
    expect(ui.queryAll('[data-slot="select-content"]').length).toBe(1);
    expect(ui.queryAll('[role="option"]').length).toBe(1);
    ui.unmount();
    const html = await renderToString(dataSelectWithUserContent);
    expect(html.match(/data-slot="select-content"/gu)?.length ?? 0).toBe(1);
    expect(html.match(/role="option"/gu)?.length ?? 0).toBe(1);
  });

  test("a data select without user content renders its own list", async () => {
    const ui = render(() => (
      <Select items={["new", "open"]} defaultOpen>
        <SelectTrigger>File</SelectTrigger>
      </Select>
    ));

    await ui.settled();
    expect(ui.queryAll('[data-slot="select-content"]').length).toBe(1);
    expect(ui.queryAll('[role="option"]').length).toBe(2);
    ui.unmount();
  });

  test("a data menu with user content renders one content", async () => {
    const ui = render(dataMenuWithUserContent);
    await ui.settled();
    expect(ui.queryAll('[data-slot="menu-content"]').length).toBe(1);
    expect(ui.queryAll('[role="menuitem"]').length).toBe(1);
    ui.unmount();
    const html = await renderToString(dataMenuWithUserContent);
    expect(html.match(/data-slot="menu-content"/gu)?.length ?? 0).toBe(1);
  });

  test("a data combobox with user content renders one list", async () => {
    const ui = render(dataComboboxWithUserContent);
    await ui.settled();
    expect(ui.queryAll('[data-slot="combobox-content"]').length).toBe(1);
    expect(ui.queryAll('[role="option"]').length).toBe(1);
    ui.unmount();
    const html = await renderToString(dataComboboxWithUserContent);
    expect(html.match(/data-slot="combobox-content"/gu)?.length ?? 0).toBe(1);
  });

  test("a data autocomplete with user content renders one list", async () => {
    const ui = render(dataAutocompleteWithUserContent);
    await ui.settled();
    expect(ui.queryAll('[data-slot="autocomplete-content"]').length).toBe(1);
    expect(ui.queryAll('[role="option"]').length).toBe(1);
    ui.unmount();
    const html = await renderToString(dataAutocompleteWithUserContent);
    expect(html.match(/data-slot="autocomplete-content"/gu)?.length ?? 0).toBe(
      1
    );
  });

  test("a data command with a user list renders one list", async () => {
    const ui = render(dataCommandWithUserList);
    await ui.settled();
    expect(ui.queryAll('[data-slot="command-list"]').length).toBe(1);
    ui.unmount();
    const html = await renderToString(dataCommandWithUserList);
    expect(html.match(/data-slot="command-list"/gu)?.length ?? 0).toBe(1);
  });

  test("a data command without a user list renders its own list", async () => {
    const ui = render(dataCommandWithoutUserList);
    await ui.settled();
    expect(ui.queryAll('[data-slot="command-list"]').length).toBe(1);
    ui.unmount();
    const html = await renderToString(dataCommandWithoutUserList);
    expect(html.match(/data-slot="command-list"/gu)?.length ?? 0).toBe(1);
  });

  test("a closed trigger menu renders no content twice", async () => {
    const ui = render(closedTriggerMenu);
    await ui.settled();
    expect(ui.queryAll('[data-slot="trigger-menu-content"]').length).toBe(0);
    ui.unmount();
    const html = await renderToString(closedTriggerMenu);
    expect(html.includes("trigger-menu-content")).toBe(false);
  });
});

function Group(props: { group: { class: string }; children: JSX.Element }) {
  return <CommandGroup {...props.group}>{props.children}</CommandGroup>;
}

function SelectGroupWrap(props: {
  group: { class: string };
  children: JSX.Element;
}) {
  return <SelectGroup {...props.group}>{props.children}</SelectGroup>;
}

function ComboboxGroupWrap(props: {
  group: { class: string };
  children: JSX.Element;
}) {
  return <ComboboxGroup {...props.group}>{props.children}</ComboboxGroup>;
}

describe("group read where tracked (54002663)", () => {
  test("a command in a group given spread props reads its group", async () => {
    const ui = render(() => (
      <Command>
        <CommandInput aria-label="Search" />
        <CommandList>
          <Group group={{ class: "group" }}>
            <CommandItem value="a" label="Alpha" />
          </Group>
        </CommandList>
      </Command>
    ));

    await ui.settled();
    expect(ui.queryAll(".group [role=option]").length).toBe(1);
    ui.unmount();
  });

  test("a select's select-all in a group given spread props reads its group", async () => {
    const ui = render(() => (
      <Select multiple defaultOpen>
        <SelectTrigger aria-label="Fruit" />
        <SelectContent>
          <SelectGroupWrap group={{ class: "group" }}>
            <SelectSelectAll>All</SelectSelectAll>
            <SelectItem value="a">Apple</SelectItem>
          </SelectGroupWrap>
        </SelectContent>
      </Select>
    ));

    await ui.settled();
    expect(ui.queryAll(".group [role=option]").length).toBe(2);
    ui.unmount();
  });

  test("a combobox's select-all in a group given spread props reads its group", async () => {
    const ui = render(() => (
      <Combobox multiple defaultOpen>
        <ComboboxInput aria-label="Fruit" />
        <ComboboxContent>
          <ComboboxGroupWrap group={{ class: "group" }}>
            <ComboboxSelectAll>All</ComboboxSelectAll>
            <ComboboxItem value="a">Apple</ComboboxItem>
          </ComboboxGroupWrap>
        </ComboboxContent>
      </Combobox>
    ));

    await ui.settled();
    expect(ui.queryAll(".group [role=option]").length).toBe(2);
    ui.unmount();
  });
});

function Card(props: { children: JSX.Element }) {
  return <div class="card">{props.children}</div>;
}

const indicatorOf = (label: Element) =>
  label.querySelector<HTMLElement>('[data-slot="tree-indicator"]');

describe("tree groups and parts (795748d3, 12431a42)", () => {
  test("a group inside a component of your own makes its item a branch", async () => {
    const ui = render(() => (
      <Tree aria-label="Docs" defaultExpanded={["guides"]}>
        <TreeItem value="guides">
          <TreeItemLabel>guides</TreeItemLabel>
          <Card>
            <TreeGroup>
              <TreeItem value="guides/start">
                <TreeItemLabel>start.md</TreeItemLabel>
              </TreeItem>
            </TreeGroup>
          </Card>
        </TreeItem>
      </Tree>
    ));

    await ui.settled();
    const label = ui
      .queryAll<HTMLElement>('[data-slot="tree-label"]')
      .find((item) => item.textContent === "guides");
    expect(label?.dataset.branch !== undefined).toBe(true);
    expect(label?.dataset.expanded !== undefined).toBe(true);
    ui.unmount();
  });

  test("a group makes its item's label and indicator a branch's, wherever it renders", async () => {
    const ui = render(() => (
      <Tree aria-label="Docs" defaultExpanded={["guides", "api"]}>
        <TreeItem value="guides">
          <TreeItemLabel>
            <TreeItemIndicator />
            guides
          </TreeItemLabel>
          <TreeGroup>
            <TreeItem value="guides/start">
              <TreeItemLabel>
                <TreeItemIndicator />
                start.md
              </TreeItemLabel>
            </TreeItem>
          </TreeGroup>
        </TreeItem>
        <TreeItem value="api">
          <TreeGroup />
          <TreeItemLabel>
            <TreeItemIndicator />
            api
          </TreeItemLabel>
        </TreeItem>
      </Tree>
    ));

    await ui.settled();

    const byText = (text: string) =>
      ui
        .queryAll<HTMLElement>('[data-slot="tree-label"]')
        .find((item) => item.textContent?.includes(text));

    for (const text of ["guides", "api"]) {
      const label = byText(text);
      expect(label).toBeTruthy();

      for (const part of [label, label ? indicatorOf(label) : null]) {
        expect(part?.dataset.branch !== undefined).toBe(true);
        expect(part?.dataset.expanded !== undefined).toBe(true);
      }
    }

    const start = byText("start.md");
    expect(start).toBeTruthy();

    for (const part of [start, start ? indicatorOf(start) : null]) {
      expect(part?.dataset.branch !== undefined).toBe(false);
      expect(part?.dataset.expanded !== undefined).toBe(false);
    }

    ui.unmount();
  });

  test("an item's label follows its disabled prop", async () => {
    let setDisabled!: (disabled: boolean) => void;

    const ui = render(() => {
      const disabled = atom(false);
      setDisabled = (next: boolean) => disabled.set(next);

      return (
        <Tree aria-label="Docs">
          <TreeItem value="readme" disabled={disabled()}>
            <TreeItemLabel>README.md</TreeItemLabel>
          </TreeItem>
        </Tree>
      );
    });

    await ui.settled();
    const label = () => ui.query<HTMLElement>('[data-slot="tree-label"]');
    expect(label()?.dataset.disabled !== undefined).toBe(false);
    setDisabled(true);
    await ui.settled();
    expect(label()?.dataset.disabled !== undefined).toBe(true);
    ui.unmount();
  });
});

describe("select scroll arrows (e5c01c9a)", () => {
  test("scroll arrows render around an open list", async () => {
    const ui = render(() => (
      <Select items={["a", "b"]} placeholder="Pick" defaultOpen>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectScrollUpArrow />
          <SelectItem value="a">Apple</SelectItem>
          <SelectItem value="b">Berry</SelectItem>
          <SelectScrollDownArrow />
        </SelectContent>
      </Select>
    ));

    await ui.settled();
    expect(ui.query('[data-slot="select-scroll-up-arrow"]') !== null).toBe(
      true
    );
    expect(ui.query('[data-slot="select-scroll-down-arrow"]') !== null).toBe(
      true
    );
    ui.unmount();
  });
});

const comboboxPlans = [
  { value: "basic", label: "Basic" },
  { value: "pro", label: "Pro Plan" },
];

const selectFruits = [
  { value: "apple", label: "Apple" },
  { value: "banana", label: "Banana" },
];

describe("combobox lazy parts (beta.25)", () => {
  test("every combobox part renders its slot on the server", async () => {
    const html = await renderToString(() => (
      <Combobox items={comboboxPlans} defaultOpen defaultValue="basic">
        <ComboboxLabel>Plan</ComboboxLabel>
        <ComboboxInput />
        <ComboboxTrigger>Toggle</ComboboxTrigger>
        <ComboboxClear keepMounted>Clear</ComboboxClear>
        <ComboboxValue>
          {(state) => <span data-combobox-value>{state.label}</span>}
        </ComboboxValue>
        <ComboboxContent>
          <ComboboxArrow />
          <ComboboxList>
            <ComboboxItem value="basic" label="Basic">
              <ComboboxItemText />
              <ComboboxItemIndicator keepMounted>✓</ComboboxItemIndicator>
            </ComboboxItem>
          </ComboboxList>
          <ComboboxEmpty>No matches</ComboboxEmpty>
          <ComboboxStatus>{(state) => `results:${state.count}`}</ComboboxStatus>
        </ComboboxContent>
      </Combobox>
    ));

    expect(html).toContain('data-slot="combobox-label"');
    expect(html).toContain('data-slot="combobox-trigger"');
    expect(html).toContain('data-slot="combobox-clear"');
    expect(html).toContain('data-slot="combobox-item-text"');
    expect(html).toContain('data-slot="combobox-item-indicator"');
    expect(html).toContain('data-slot="combobox-arrow"');
    expect(html).toContain('data-slot="combobox-empty"');
    expect(html).toContain('data-slot="combobox-status"');
    expect(html).toContain("data-combobox-value");
    expect(html).toContain("Basic");
    expect(html).toMatch(/results:\d+/u);
    expect(html.match(/data-slot="combobox-list"/gu)?.length ?? 0).toBe(1);
    expect(html).not.toContain("keepmounted");
  });

  test("filtering, selection and clear update the lazy parts", async () => {
    let picked: unknown = "unset";

    const ui = render(() => (
      <Combobox
        items={comboboxPlans}
        defaultOpen
        onValueChange={(next: unknown) => {
          picked = next;
        }}
      >
        <ComboboxLabel>Plan</ComboboxLabel>
        <ComboboxInput />
        <ComboboxClear>Clear</ComboboxClear>
        <ComboboxValue>
          {(state) => <span data-combobox-value>{state.labels.join("|")}</span>}
        </ComboboxValue>
        <ComboboxTrigger>Toggle</ComboboxTrigger>
        <ComboboxContent keepMounted>
          <ComboboxList>
            <ComboboxItem value="basic" label="Basic">
              <ComboboxItemText />
              <ComboboxItemIndicator>✓</ComboboxItemIndicator>
            </ComboboxItem>
            <ComboboxItem value="pro" label="Pro Plan">
              <ComboboxItemText />
              <ComboboxItemIndicator>✓</ComboboxItemIndicator>
            </ComboboxItem>
          </ComboboxList>
          <ComboboxEmpty>No matches</ComboboxEmpty>
          <ComboboxStatus>{(state) => `${state.count} results`}</ComboboxStatus>
          <ComboboxArrow />
        </ComboboxContent>
      </Combobox>
    ));

    await ui.settled();

    const input = ui.query<HTMLInputElement>('[data-slot="combobox-input"]');
    const label = ui.query<HTMLLabelElement>('[data-slot="combobox-label"]');

    expect(label?.getAttribute("for")).toBe(input?.id);
    expect(input?.getAttribute("aria-expanded")).toBe("true");
    expect(
      ui.query('[data-slot="combobox-trigger"]')?.getAttribute("type")
    ).toBe("button");
    expect(ui.query('[data-slot="combobox-arrow"]')).not.toBe(null);
    expect(ui.queryAll('[data-slot="combobox-item-indicator"]').length).toBe(0);
    expect(
      ui.query('[data-slot="combobox-empty"]:not([data-empty])')
    ).not.toBeNull();
    expect(
      ui.query('[data-slot="combobox-status"]')?.getAttribute("aria-live")
    ).toBe("polite");

    await ui.input('[data-slot="combobox-input"]', "ba");
    await ui.settled();
    expect(ui.query('[data-slot="combobox-item-text"] mark')?.textContent).toBe(
      "Ba"
    );

    const basic = ui
      .queryAll('[role="option"]')
      .find((option) => option.textContent?.includes("Basic"));

    basic?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await ui.settled();
    expect(picked).toBe("basic");
    expect(input?.value).toBe("Basic");
    expect(ui.query("[data-combobox-value]")?.textContent).toBe("Basic");
    expect(ui.queryAll('[data-slot="combobox-item-indicator"]').length).toBe(1);
    expect(
      ui.query<HTMLElement>('[data-slot="combobox-item-indicator"]')?.dataset
        .selected
    ).toBe("");
    expect(ui.query('[data-slot="combobox-clear"]')).not.toBe(null);

    await ui.click('[data-slot="combobox-trigger"]');
    await ui.settled();
    await ui.input('[data-slot="combobox-input"]', "zzz");
    await ui.settled();
    expect(
      ui.query<HTMLElement>('[data-slot="combobox-empty"]')?.dataset.empty
    ).toBe("");
    expect(ui.query('[data-slot="combobox-empty"]')?.textContent).toContain(
      "No matches"
    );

    ui.query('[data-slot="combobox-clear"]')?.dispatchEvent(
      new MouseEvent("click", { bubbles: true })
    );
    await ui.settled();
    expect(picked).toBe(null);
    expect(input?.value).toBe("");
    expect(ui.query('[data-slot="combobox-clear"]')).toBe(null);
    expect(ui.query("[data-combobox-value]")?.textContent).toBe("");
    ui.unmount();
  });

  test("a clear part added after the first render installs its feature", async () => {
    let setShow!: (next: boolean) => void;
    let cleared = false;

    const ui = render(() => {
      const show = atom(false);
      setShow = (next: boolean) => show.set(next);

      return (
        <Combobox
          items={comboboxPlans}
          defaultValue="basic"
          onValueChange={(next: unknown) => {
            cleared = next === null;
          }}
        >
          <ComboboxInput aria-label="Plan" />
          {show() ? <ComboboxClear>Clear</ComboboxClear> : null}
        </Combobox>
      );
    });

    await ui.settled();
    expect(ui.query('[data-slot="combobox-clear"]')).toBe(null);

    setShow(true);
    await ui.settled();

    const clear = ui.query('[data-slot="combobox-clear"]');

    expect(clear?.getAttribute("type")).toBe("button");
    clear?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await ui.settled();
    expect(cleared).toBe(true);
    ui.unmount();
  });
});

describe("select search and lazy parts (beta.25)", () => {
  test("search and lazy parts render on the server", async () => {
    const html = await renderToString(() => (
      <Select items={selectFruits} defaultOpen>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent initialFocus="none" finalFocus="none">
          <SelectInput aria-label="Filter" />
          <SelectList>
            <SelectItem value="apple" label="Apple">
              <SelectItemText />
              <SelectItemIndicator keepMounted>✓</SelectItemIndicator>
            </SelectItem>
          </SelectList>
          <SelectEmpty>No fruit</SelectEmpty>
          <SelectStatus>{(state) => `status:${state.status}`}</SelectStatus>
          <SelectClear keepMounted>Clear</SelectClear>
          <SelectArrow />
        </SelectContent>
      </Select>
    ));

    expect(html).toContain('data-slot="select-input"');
    expect(html).toContain('data-slot="select-list"');
    expect(html).toContain('data-slot="select-empty"');
    expect(html).toContain('data-slot="select-status"');
    expect(html).toContain("status:idle");
    expect(html).toContain('data-slot="select-clear"');
    expect(html).toContain('data-slot="select-arrow"');
    expect(html).toContain('data-slot="select-item-text"');
    expect(html).toContain('data-slot="select-item-indicator"');
    expect(html.match(/data-slot="select-list"/gu)?.length ?? 0).toBe(1);
    expect(html).not.toContain("keepmounted");
    expect(html).not.toMatch(/initialfocus|finalfocus/iu);
  });

  test("search filters, marks, selects and clears", async () => {
    let picked: unknown = "unset";

    const ui = render(() => (
      <Select
        items={selectFruits}
        defaultOpen
        onValueChange={(next: unknown) => {
          picked = next;
        }}
      >
        <SelectTrigger aria-label="Fruit">
          <SelectValue placeholder="Pick" />
        </SelectTrigger>
        <SelectClear>Clear</SelectClear>
        <SelectContent>
          <SelectInput aria-label="Filter" />
          <SelectList>
            <SelectItem value="apple" label="Apple">
              <SelectItemText />
            </SelectItem>
            <SelectItem value="banana" label="Banana">
              <SelectItemText />
            </SelectItem>
          </SelectList>
          <SelectEmpty>No fruit</SelectEmpty>
          <SelectStatus>{(state) => `${state.count} results`}</SelectStatus>
          <SelectArrow />
        </SelectContent>
      </Select>
    ));

    await ui.settled();
    expect(ui.query('[data-slot="select-input"]')?.getAttribute("role")).toBe(
      "combobox"
    );
    expect(ui.query('[data-slot="select-list"]')?.getAttribute("role")).toBe(
      "listbox"
    );
    expect(ui.query('[data-slot="select-clear"]')).toBe(null);
    expect(
      ui.query('[data-slot="select-status"]')?.getAttribute("aria-live")
    ).toBe("polite");

    await ui.input('[data-slot="select-input"]', "ap");
    await ui.settled();
    expect(ui.query('[data-slot="select-item-text"] mark')?.textContent).toBe(
      "Ap"
    );
    const visible = ui
      .queryAll('[role="option"]')
      .filter((option) => !option.hasAttribute("hidden"));

    expect(visible.length).toBe(1);
    expect(visible[0]?.textContent).toBe("Apple");

    visible[0]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await ui.settled();
    expect(picked).toBe("apple");
    expect(ui.query('[data-slot="select-trigger"]')?.textContent).toContain(
      "Apple"
    );
    expect(ui.query('[data-slot="select-clear"]')).not.toBe(null);

    ui.query('[data-slot="select-clear"]')?.dispatchEvent(
      new MouseEvent("click", { bubbles: true })
    );
    await ui.settled();
    expect(picked).toBe(null);
    expect(ui.query('[data-slot="select-clear"]')).toBe(null);
    expect(ui.query('[data-slot="select-trigger"]')?.textContent).toContain(
      "Pick"
    );
    ui.unmount();
  });

  test("empty and status follow the search", async () => {
    const ui = render(() => (
      <Select items={selectFruits} defaultOpen>
        <SelectTrigger aria-label="Fruit">
          <SelectValue placeholder="Pick" />
        </SelectTrigger>
        <SelectContent>
          <SelectInput aria-label="Filter" />
          <SelectList>
            <SelectItem value="apple" label="Apple">
              Apple
            </SelectItem>
            <SelectItem value="banana" label="Banana">
              Banana
            </SelectItem>
          </SelectList>
          <SelectEmpty>No fruit</SelectEmpty>
          <SelectStatus>{(state) => `${state.count} results`}</SelectStatus>
        </SelectContent>
      </Select>
    ));

    await ui.settled();
    const empty = () => ui.query<HTMLElement>('[data-slot="select-empty"]');

    expect(empty()?.matches(":not([data-empty])")).toBe(true);
    expect(ui.query('[data-slot="select-status"]')?.textContent).toMatch(
      /\d+ results/u
    );

    await ui.input('[data-slot="select-input"]', "zz");
    await ui.settled();
    expect(empty()?.dataset.empty).toBe("");
    expect(empty()?.textContent).toContain("No fruit");
    ui.unmount();
  });

  test("select search installs when its first part later renders", async () => {
    let setShow!: (next: boolean) => void;

    const ui = render(() => {
      const show = atom(false);
      setShow = (next: boolean) => show.set(next);

      return (
        <Select items={selectFruits} defaultOpen>
          <SelectTrigger aria-label="Fruit">
            <SelectValue placeholder="Pick" />
          </SelectTrigger>
          <SelectContent>
            {show() ? <SelectInput aria-label="Filter" /> : null}
            <SelectItem value="apple" label="Apple">
              Apple
            </SelectItem>
            <SelectItem value="banana" label="Banana">
              Banana
            </SelectItem>
          </SelectContent>
        </Select>
      );
    });

    await ui.settled();
    expect(ui.query('[data-slot="select-input"]')).toBe(null);

    setShow(true);
    await ui.settled();

    const input = ui.query('[data-slot="select-input"]');

    expect(input?.getAttribute("role")).toBe("combobox");
    await ui.input('[data-slot="select-input"]', "ba");
    await ui.settled();
    const visible = ui
      .queryAll('[role="option"]')
      .filter((option) => !option.hasAttribute("hidden"));

    expect(visible.length).toBe(1);
    expect(visible[0]?.textContent).toContain("Banana");
    ui.unmount();
  });

  test("content forwards initialFocus to core", async () => {
    const ui = render(() => (
      <Select items={selectFruits}>
        <SelectTrigger aria-label="Fruit">
          <SelectValue />
        </SelectTrigger>
        <SelectContent initialFocus="none" finalFocus="none">
          <SelectItem value="apple" label="Apple">
            Apple
          </SelectItem>
        </SelectContent>
      </Select>
    ));

    await ui.settled();
    const trigger = ui.query<HTMLElement>('[data-slot="select-trigger"]');

    trigger?.focus();
    trigger?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
    );
    await ui.settled();
    expect(ui.query('[data-slot="select-content"]')).not.toBe(null);
    expect(document.activeElement).toBe(trigger);
    ui.unmount();
  });
});
