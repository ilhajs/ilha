// Adapter-sync tests: behavior parity for the adapter slice with
// `@ui-sdk/solid` beta.3 → beta.25 (primitive, controller-target, popup,
// dialog-parts, popover, overlays, dialog, tooltip, hover-card, drawer, menu,
// trigger-menu, navigation-menu).
import { describe, expect, spyOn, test } from "bun:test";

import { atom, renderToString } from "ilha";
import { render } from "ilha/test";

import { Button } from "./button.tsx";
import { Calendar, CalendarGrid, CalendarNext } from "./calendar.tsx";
import { Command, CommandInput, CommandItem, CommandList } from "./command.tsx";
import {
  createDialogController,
  Dialog,
  DialogContent,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
  DialogViewport,
} from "./dialog.tsx";
import { FileInput, FileInputTrigger } from "./file-input.tsx";
import {
  Menu,
  MenuArrow,
  MenuContent,
  MenuItem,
  MenuTrigger,
} from "./menu.tsx";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuList,
  NavigationMenuTrigger,
  NavigationMenuViewport,
} from "./navigation-menu.tsx";
import { OTPInput } from "./otp-input.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "./popover.tsx";
import { noContainer, resolvePopupContainer, rootContainer } from "./popup.ts";
import { Tabs, TabsList, TabsTab } from "./tabs.tsx";
import {
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipShortcut,
  TooltipTrigger,
} from "./tooltip.tsx";

describe("inline content (fcb43829)", () => {
  test("dialog content renders in place with inline and leaks no attribute", async () => {
    const ui = render(() => (
      <Dialog defaultOpen>
        <DialogContent inline aria-label="Inline dialog">
          Hello
        </DialogContent>
      </Dialog>
    ));

    await ui.settled();
    const content = ui.query('[aria-label="Inline dialog"]');
    expect(content !== null).toBe(true);
    expect(content?.hasAttribute("inline")).toBe(false);
    expect(ui.text()).toContain("Hello");
    ui.unmount();
  });

  test("popover content renders in place with inline and leaks no attribute", async () => {
    const ui = render(() => (
      <Popover defaultOpen>
        <PopoverContent inline>Panel</PopoverContent>
      </Popover>
    ));

    await ui.settled();
    expect(ui.text()).toContain("Panel");
    expect(ui.queryAll("[inline]").length).toBe(0);
    ui.unmount();
  });
});

describe("boolean render attributes (798e7c14)", () => {
  test("a disabled part rendered as a Button through render disables the button", async () => {
    const ui = render(() => (
      <div>
        <Popover>
          <PopoverTrigger
            disabled
            render={(props) => <Button {...props}>Open</Button>}
          />
          <PopoverContent>Content</PopoverContent>
        </Popover>
        <FileInput disabled>
          <FileInputTrigger
            render={(props) => <Button {...props}>Choose files</Button>}
          />
        </FileInput>
      </div>
    ));

    await ui.settled();
    const buttons = ui.queryAll<HTMLButtonElement>("button");
    expect(buttons.map((button) => button.textContent)).toEqual([
      "Open",
      "Choose files",
    ]);

    for (const button of buttons) {
      expect(button.disabled).toBe(true);
    }

    ui.unmount();
  });
});

describe("render tracking (7cf20f03)", () => {
  test("a part follows a render that changes after it mounts", async () => {
    let setLink!: (next: boolean) => void;

    const ui = render(() => {
      const link = atom(true);
      setLink = (next: boolean) => link.set(next);
      const current = link();

      return (
        <Button
          disabled={!current}
          render={
            current
              ? (props: Record<string, unknown>) => (
                  <a {...props} href="#x">
                    Open
                  </a>
                )
              : undefined
          }
        >
          Open
        </Button>
      );
    });

    await ui.settled();
    expect(ui.query("[data-slot=button]")?.tagName).toBe("A");
    setLink(false);
    await ui.settled();
    const button = ui.query("[data-slot=button]");
    expect(button?.tagName).toBe("BUTTON");
    expect(button?.hasAttribute("disabled")).toBe(true);
    setLink(true);
    await ui.settled();
    expect(ui.query("[data-slot=button]")?.getAttribute("href")).toBe("#x");
    ui.unmount();
  });
});

describe("author aria states (FieldsSync b751b37e)", () => {
  test("an author's boolean aria-* props paint as tokens", async () => {
    const ui = render(() => (
      <div>
        <OTPInput aria-busy={true} aria-label="Code" />
        <Button aria-pressed={false}>Save</Button>
      </div>
    ));

    await ui.settled();
    expect(ui.query("input")?.getAttribute("aria-busy")).toBe("true");
    expect(ui.query("button")?.getAttribute("aria-pressed")).toBe("false");
    ui.unmount();
  });
});

function FocusesWhileRendering() {
  document.querySelector<HTMLElement>("#target")?.focus();

  return <span>moved</span>;
}

describe("untracked handlers (7f35e977)", () => {
  test("a part handler that runs while another component renders moves focus", async () => {
    let setMoving!: (next: boolean) => void;

    const ui = render(() => {
      const moving = atom(false);
      setMoving = (next: boolean) => moving.set(next);

      return (
        <div>
          <input aria-label="Target" id="target" />
          <Tooltip>
            <TooltipTrigger>Move</TooltipTrigger>
            <TooltipContent>Moves focus</TooltipContent>
          </Tooltip>
          {moving() ? <FocusesWhileRendering /> : null}
        </div>
      );
    });

    await ui.settled();
    ui.query<HTMLElement>("button")?.focus();
    await ui.settled();
    expect(ui.query('[role="tooltip"]') !== null).toBe(true);
    setMoving(true);
    await ui.settled();
    expect(document.activeElement?.id).toBe("target");
    ui.unmount();
  });
});

describe("rebinding (f3fe140e, 025d6d7a)", () => {
  test("tabs reversed in place keep arrow keys moving through every tab", async () => {
    let setValues!: (next: string[]) => void;

    const ui = render(() => {
      const values = atom(["one", "two", "three"]);
      setValues = (next: string[]) => values.set(next);

      return (
        <Tabs defaultValue="one">
          <TabsList aria-label="Numbers">
            {values().map((value) => (
              <TabsTab value={value}>{value}</TabsTab>
            ))}
          </TabsList>
        </Tabs>
      );
    });

    await ui.settled();
    setValues(["three", "two", "one"]);
    await ui.settled();
    const tabs = ui.queryAll<HTMLElement>('[role="tab"]');
    tabs[0]?.click();
    tabs[0]?.focus();
    await ui.settled();
    const reached: string[] = [];

    for (let i = 0; i < 3; i += 1) {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" })
      );
      // oxlint-disable-next-line no-await-in-loop -- sequential keyboard navigation steps
      await ui.settled();
      reached.push(document.activeElement?.textContent ?? "");
    }

    expect(reached).toEqual(["two", "one", "three"]);
    ui.unmount();
  });

  test("a week the next month shows too keeps its own part", async () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {});

    const ui = render(() => (
      <Calendar locale="en-US" defaultMonth="2026-11">
        <CalendarNext>Next</CalendarNext>
        <CalendarGrid />
      </Calendar>
    ));

    await ui.settled();
    ui.query<HTMLElement>("[data-slot=calendar-next]")?.click();
    await ui.settled();
    const messages = warn.mock.calls.flat().join("\n");
    warn.mockRestore();
    expect(messages).not.toContain("share the key");
    ui.unmount();
  });
});

describe("morph preservation", () => {
  test("imperative popover and style attributes survive component re-renders", async () => {
    let setLabel!: (v: string) => void;

    const ui = render(() => {
      const label = atom("Initial");
      setLabel = (v) => label.set(v);

      return (
        <Dialog defaultOpen>
          <DialogContent>
            <DialogTitle>{label()}</DialogTitle>
          </DialogContent>
        </Dialog>
      );
    });

    await ui.settled();
    const content = ui.query<HTMLElement>("[data-slot=dialog-content]");
    expect(content).toBeTruthy();

    if (!content) {
      throw new Error("missing dialog content");
    }

    content.setAttribute("popover", "manual");
    content.style.setProperty("--dialog-stack", "0");
    setLabel("Updated");
    await ui.settled();
    expect(content.getAttribute("popover")).toBe("manual");
    expect(content.style.getPropertyValue("--dialog-stack")).toBe("0");
    expect(content.textContent).toContain("Updated");
    ui.unmount();
  });

  test("command arrow keys keep data-highlighted and aria-activedescendant across renders", async () => {
    const ui = render(() => (
      <Command loop>
        <CommandInput aria-label="Search" />
        <CommandList>
          <CommandItem value="first">First</CommandItem>
          <CommandItem value="second">Second</CommandItem>
        </CommandList>
      </Command>
    ));

    await ui.settled();
    const input = ui.query<HTMLInputElement>("input");
    expect(input).toBeTruthy();

    if (!input) {
      throw new Error("missing command input");
    }

    input.focus();
    await ui.settled();
    input.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, key: "ArrowDown" })
    );
    await ui.settled();
    const highlighted = ui.query<HTMLElement>("[data-highlighted]");
    expect(highlighted?.textContent).toBe("Second");
    expect(input.getAttribute("aria-activedescendant")).toBe(
      highlighted?.id ?? null
    );
    ui.unmount();
  });

  test("navigation menu renders open content inside NavigationMenuViewport", async () => {
    const ui = render(() => (
      <NavigationMenu aria-label="Main">
        <NavigationMenuList>
          <NavigationMenuItem value="docs">
            <NavigationMenuTrigger>Docs</NavigationMenuTrigger>
            <NavigationMenuContent>Guides panel</NavigationMenuContent>
          </NavigationMenuItem>
        </NavigationMenuList>
        <NavigationMenuViewport />
      </NavigationMenu>
    ));

    await ui.settled();
    ui.query<HTMLButtonElement>("[data-slot=navigation-menu-trigger]")?.click();
    await ui.settled();
    const viewport = ui.query<HTMLElement>(
      "[data-slot=navigation-menu-viewport]"
    );
    const content = ui.query<HTMLElement>(
      "[data-slot=navigation-menu-content]"
    );
    expect(viewport).toBeTruthy();
    expect(content).toBeTruthy();
    expect(content ? viewport?.contains(content) : false).toBe(true);
    ui.unmount();
  });
});

describe("dialog viewport (85f8589)", () => {
  test("a placed viewport wraps the content and marks it", async () => {
    const ui = render(() => (
      <Dialog defaultOpen>
        <DialogTrigger>Open</DialogTrigger>
        <DialogViewport aria-label="Dialog viewport">
          <DialogContent>
            <DialogTitle>Terms</DialogTitle>
          </DialogContent>
        </DialogViewport>
      </Dialog>
    ));

    await ui.settled();
    const viewport = ui.query<HTMLElement>('[data-slot="dialog-viewport"]');
    const content = ui.query<HTMLElement>('[data-slot="dialog-content"]');
    expect(viewport).toBeTruthy();
    expect(content).toBeTruthy();
    expect(content ? viewport?.contains(content) : false).toBe(true);
    expect(content?.dataset.viewport).toBeDefined();
    expect(viewport?.dataset.open).toBe("");
    expect(ui.text()).toContain("Terms");
    ui.unmount();
  });

  test("a keepMounted viewport stays hidden while closed", async () => {
    const ui = render(() => (
      <Dialog>
        <DialogViewport keepMounted aria-label="Kept viewport">
          <DialogContent>
            <DialogTitle>Terms</DialogTitle>
          </DialogContent>
        </DialogViewport>
      </Dialog>
    ));

    await ui.settled();
    const viewport = ui.query<HTMLElement>('[data-slot="dialog-viewport"]');
    expect(viewport).toBeTruthy();
    expect(viewport?.hasAttribute("hidden")).toBe(true);
    expect(
      viewport?.querySelector('[data-slot="dialog-content"]') !== null
    ).toBe(true);
    ui.unmount();
  });

  test("an open viewport renders with its content during SSR", async () => {
    const html = await renderToString(() => (
      <Dialog defaultOpen>
        <DialogViewport aria-label="SSR viewport">
          <DialogContent>
            <DialogTitle>Terms</DialogTitle>
          </DialogContent>
        </DialogViewport>
      </Dialog>
    ));

    expect(html).toContain('data-slot="dialog-viewport"');
    expect(html).toContain('data-slot="dialog-content"');
    expect(html).toContain("Terms");
  });
});

describe("trigger props (1142a20)", () => {
  test("a trigger inside its own dialog given that controller renders bound", async () => {
    const shared = createDialogController();
    const html = await renderToString(() => (
      <Dialog controller={shared}>
        <DialogTrigger controller={shared} shortcut="mod+k">
          Edit <DialogShortcut />
        </DialogTrigger>
      </Dialog>
    ));

    expect(html).toContain('data-slot="dialog-trigger"');
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain("Ctrl+K");
  });
});

describe("menu arrow (ec55c6a)", () => {
  test("an open menu renders its arrow", async () => {
    const ui = render(() => (
      <Menu defaultOpen>
        <MenuTrigger>Open</MenuTrigger>
        <MenuContent>
          <MenuItem value="edit">Edit</MenuItem>
          <MenuArrow aria-label="Menu arrow" />
        </MenuContent>
      </Menu>
    ));

    await ui.settled();
    const arrow = ui.query<HTMLElement>('[data-slot="menu-arrow"]');
    expect(arrow).toBeTruthy();
    expect(arrow?.getAttribute("aria-hidden")).toBe("true");
    ui.unmount();
  });

  test("the arrow installs its lazy feature during SSR", async () => {
    const html = await renderToString(() => (
      <Menu defaultOpen>
        <MenuTrigger>Open</MenuTrigger>
        <MenuContent>
          <MenuItem value="edit">Edit</MenuItem>
          <MenuArrow aria-label="Menu arrow" />
        </MenuContent>
      </Menu>
    ));

    expect(html).toContain('data-slot="menu-arrow"');
  });
});

describe("tooltip lazy parts (64223f1)", () => {
  test("arrow and shortcut render with the tooltip's shortcut", async () => {
    const ui = render(() => (
      <Tooltip defaultOpen shortcut="mod+s">
        <TooltipTrigger>Save</TooltipTrigger>
        <TooltipContent>
          Save changes
          <TooltipArrow aria-label="Tooltip arrow" />
          <TooltipShortcut />
        </TooltipContent>
      </Tooltip>
    ));

    await ui.settled();
    const arrow = ui.query<HTMLElement>('[data-slot="tooltip-arrow"]');
    expect(arrow).toBeTruthy();
    expect(arrow?.getAttribute("aria-hidden")).toBe("true");
    expect(ui.query('[data-slot="tooltip-shortcut"]')?.textContent).toContain(
      "Ctrl+S"
    );
    ui.unmount();
  });

  test("both install their lazy features during SSR", async () => {
    const html = await renderToString(() => (
      <Tooltip defaultOpen shortcut="mod+s">
        <TooltipTrigger>Save</TooltipTrigger>
        <TooltipContent>
          Save changes
          <TooltipArrow aria-label="Tooltip arrow" />
          <TooltipShortcut />
        </TooltipContent>
      </Tooltip>
    ));

    expect(html).toContain('data-slot="tooltip-arrow"');
    expect(html).toContain("Ctrl+S");
  });
});

describe("shared popup container helpers", () => {
  test("root blocks an outer container and content falls back to its root", () => {
    const outer = document.createElement("div");
    const own = document.createElement("div");
    const root = rootContainer({ container: own }, noContainer);
    expect(root.container()).toBe(own);
    expect(rootContainer({}, root.container).container()).toBe(undefined);
    expect(resolvePopupContainer({}, root.container)()).toBe(own);
    expect(resolvePopupContainer({ container: outer }, root.container)()).toBe(
      outer
    );
  });
});
