// SSR -> hydration tests for @ilha/ui-sdk components.
import { describe, expect, spyOn, test } from "bun:test";

import { atom, renderToString, watch } from "ilha";
import { render } from "ilha/test";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "./dialog.tsx";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "./segmented-control.tsx";
import { Switch, SwitchThumb } from "./switch.tsx";
import {
  Tabs,
  TabsIndicator,
  TabsList,
  TabsPanel,
  TabsTab,
  TabsTabIcon,
} from "./tabs.tsx";

type ThemeMode = "system" | "light" | "dark";

const MODES: readonly { value: ThemeMode; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const parseThemeMode = (raw: string | null): ThemeMode =>
  raw === "light" || raw === "dark" || raw === "system" ? raw : "system";

const readStoredTheme = (): ThemeMode => {
  try {
    return parseThemeMode(window.localStorage.getItem("theme"));
  } catch {
    return "system";
  }
};

const applyDocumentTheme = (mode: ThemeMode, systemDark: boolean): void => {
  const dark = mode === "dark" || (mode === "system" && systemDark);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
};

function AppearanceControl(props: {
  getSystemDark: () => boolean;
  onSystemDarkChange: (listener: () => void) => () => void;
}) {
  const mode = atom<ThemeMode>("system");

  watch.once(({ ssr }) => {
    if (ssr) {
      return;
    }

    const initial = readStoredTheme();
    mode.set(initial);
    applyDocumentTheme(initial, props.getSystemDark());

    return props.onSystemDarkChange(() => {
      if (mode() === "system") {
        applyDocumentTheme("system", props.getSystemDark());
      }
    });
  });

  const choose = (next: string | null) => {
    const parsed = parseThemeMode(next);
    mode.set(parsed);

    try {
      window.localStorage.setItem("theme", parsed);
    } catch {
      // Persistence unavailable; document theme still applies.
    }

    applyDocumentTheme(parsed, props.getSystemDark());
  };

  return (
    <SegmentedControl
      aria-label="Appearance"
      value={mode()}
      onValueChange={choose}
    >
      {MODES.map((option) => (
        <SegmentedControlItem key={option.value} value={option.value}>
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

const currentDocumentTheme = () => document.documentElement.dataset.theme;

const SwitchView = () => (
  <Switch>
    <SwitchThumb />
  </Switch>
);

describe("SSR -> hydrate", () => {
  test("Switch hydrates server HTML without ILHA006 and toggles on click", async () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {
      // capture hydration mismatch warnings
    });
    const container = document.createElement("div");
    let ui: ReturnType<typeof render> | undefined;

    try {
      const html = await renderToString(SwitchView);
      expect(html).toContain('aria-checked="false"');
      expect(html).toContain('data-slot="switch-thumb"');

      container.innerHTML = html;
      document.body.append(container);

      ui = render(SwitchView, { container, hydrate: true });
      await ui.settled();

      const warnings = warn.mock.calls.flat().join("\n");
      expect(warnings).not.toContain("ILHA006");
      expect(ui.query('[data-slot="switch-thumb"]')).not.toBe(null);
      expect(ui.query("button")?.getAttribute("aria-checked")).toBe("false");

      await ui.click("button");
      expect(ui.query("button")?.getAttribute("aria-checked")).toBe("true");
    } finally {
      warn.mockRestore();
      ui?.unmount();
      container.remove();
    }
  });

  test("Tabs hydrates server HTML and supports ArrowRight navigation", async () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {
      // capture hydration mismatch warnings
    });
    let ui: ReturnType<typeof render> | undefined;

    try {
      ui = render(
        () => (
          <Tabs defaultValue="one">
            <TabsList aria-label="Sections">
              <TabsTab value="one">
                <TabsTabIcon mirror>→</TabsTabIcon>
                One
              </TabsTab>
              <TabsTab value="two">Two</TabsTab>
              <TabsIndicator followHover />
            </TabsList>
            <TabsPanel value="one">Panel one</TabsPanel>
            <TabsPanel value="two">Panel two</TabsPanel>
          </Tabs>
        ),
        { ssr: true }
      );

      await ui.settled();
      const warnings = warn.mock.calls.flat().join("\n");
      expect(warnings).not.toContain("ILHA006");

      const tabs = ui.queryAll<HTMLElement>('[role="tab"]');
      expect(
        tabs[0]?.querySelector("[data-mirror]")?.getAttribute("aria-hidden")
      ).toBe("true");
      expect(
        ui.query<HTMLElement>('[role="presentation"]')?.dataset.orientation
      ).toBe("horizontal");
      expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
      expect(ui.text()).toContain("Panel one");

      tabs[0]?.focus();
      tabs[0]?.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" })
      );
      await ui.settled();
      expect(tabs[1]?.getAttribute("aria-selected")).toBe("true");
      expect(ui.text()).toContain("Panel two");
    } finally {
      warn.mockRestore();
      ui?.unmount();
    }
  });

  test("Dialog hydrates closed trigger, opens inline on click, and closes on Escape", async () => {
    const warn = spyOn(console, "warn").mockImplementation(() => {
      // capture hydration mismatch warnings
    });
    let ui: ReturnType<typeof render> | undefined;

    try {
      ui = render(
        () => (
          <Dialog>
            <DialogTrigger>Open settings</DialogTrigger>
            <DialogContent>
              <DialogTitle>Settings</DialogTitle>
              <DialogClose>Done</DialogClose>
            </DialogContent>
          </Dialog>
        ),
        { ssr: true }
      );

      await ui.settled();
      const warnings = warn.mock.calls.flat().join("\n");
      expect(warnings).not.toContain("ILHA006");
      expect(ui.query('[role="dialog"]')).toBe(null);

      await ui.click("button");
      expect(ui.query('[role="dialog"]')).not.toBe(null);
      expect(ui.text()).toContain("Settings");

      ui.query('[role="dialog"]')?.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "Escape" })
      );
      await ui.settled();
      expect(ui.query('[role="dialog"]')).toBe(null);
    } finally {
      warn.mockRestore();
      ui?.unmount();
    }
  });

  test("Appearance SegmentedControl hydrates with persistence, system preference, and keyboard navigation", async () => {
    window.localStorage.removeItem("theme");
    delete document.documentElement.dataset.theme;

    let systemDark = false;
    const listeners = new Set<() => void>();

    const onSystemDarkChange = (listener: () => void) => {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    };

    const setSystemDark = (next: boolean) => {
      systemDark = next;

      for (const listener of listeners) {
        listener();
      }
    };

    const warn = spyOn(console, "warn").mockImplementation(() => {
      // capture hydration mismatch warnings
    });
    const container = document.createElement("div");
    let ui: ReturnType<typeof render> | undefined;

    const View = () => (
      <AppearanceControl
        getSystemDark={() => systemDark}
        onSystemDarkChange={onSystemDarkChange}
      />
    );

    try {
      // 1. Server render produces deterministic default state without touching storage.
      const html = await renderToString(View);
      expect(html).toContain("System");
      expect(html).toContain("Light");
      expect(html).toContain("Dark");

      // 2. Hydrate on client with a persisted "dark" preference.
      window.localStorage.setItem("theme", "dark");
      container.innerHTML = html;
      document.body.append(container);

      ui = render(View, { container, hydrate: true });
      await ui.settled();

      const warnings = warn.mock.calls.flat().join("\n");
      expect(warnings).not.toContain("ILHA006");

      const buttons = () => ui?.queryAll<HTMLButtonElement>("button") ?? [];
      expect(buttons().length).toBe(3);
      expect(buttons()[2]?.getAttribute("aria-checked")).toBe("true");
      expect(currentDocumentTheme()).toBe("dark");

      // 3. Keyboard navigation (ArrowRight wraps Dark -> System) persists and follows OS changes.
      buttons()[2]?.focus();
      buttons()[2]?.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" })
      );
      await ui.settled();

      expect(buttons()[0]?.getAttribute("aria-checked")).toBe("true");
      expect(window.localStorage.getItem("theme")).toBe("system");
      expect(currentDocumentTheme()).toBe("light");

      setSystemDark(true);
      expect(currentDocumentTheme()).toBe("dark");

      // 4. Explicit "Light" selection ignores subsequent OS changes and persists.
      buttons()[1]?.click();
      await ui.settled();

      expect(buttons()[1]?.getAttribute("aria-checked")).toBe("true");
      expect(window.localStorage.getItem("theme")).toBe("light");
      expect(currentDocumentTheme()).toBe("light");

      setSystemDark(false);
      setSystemDark(true);
      expect(currentDocumentTheme()).toBe("light");
    } finally {
      warn.mockRestore();
      ui?.unmount();
      container.remove();
      window.localStorage.removeItem("theme");
      delete document.documentElement.dataset.theme;
    }
  });
});
