// StyleX integration tests: `stylex.props(...)`, `stylex.attrs(...)`,
// dynamic camelCase CSS custom properties, and combining with core attributes.
import { describe, expect, test } from "bun:test";

import * as stylex from "@stylexjs/stylex";
import { atom } from "ilha";
import { render } from "ilha/test";

import { Button } from "./button.tsx";
import { Dialog, DialogContent, DialogTitle } from "./dialog.tsx";
import { Toggle } from "./toggle.tsx";

const dynamicStyle = (bg: string | null) =>
  [
    { $$css: true, backgroundColor: bg ? "x1bg" : "" },
    bg ? { "--x-backgroundColor": bg } : {},
  ] as unknown as stylex.StyleXStyles;

const dynamicDialog = (accent: string) =>
  [
    { $$css: true, borderColor: "x1border" },
    { "--x-borderColor": accent },
  ] as unknown as stylex.StyleXStyles;

describe("StyleX compatibility", () => {
  test("stylex.props() spreads className and merges with class", async () => {
    const compiled = {
      $$css: true,
      color: "x1color",
      padding: "x1pad",
    } as unknown as stylex.StyleXStyles;

    const ui = render(() => (
      <Button class="extra" {...stylex.props(compiled)}>
        Save
      </Button>
    ));

    await ui.settled();
    const button = ui.query<HTMLButtonElement>("button");
    expect(button?.getAttribute("class")).toContain("extra");
    expect(button?.getAttribute("class")).toContain("x1color");
    expect(button?.getAttribute("class")).toContain("x1pad");
    expect(button?.hasAttribute("classname")).toBe(false);
    ui.unmount();
  });

  test("stylex.attrs() spreads class and style string cleanly", async () => {
    const compiled = {
      $$css: true,
      display: "x1flex",
    } as unknown as stylex.StyleXStyles;

    const ui = render(() => <Toggle {...stylex.attrs(compiled)}>Pin</Toggle>);

    await ui.settled();
    const button = ui.query<HTMLButtonElement>("button");
    expect(button?.getAttribute("class")).toBe("x1flex");
    expect(button?.dataset.slot).toBe("toggle");
    ui.unmount();
  });

  test("preserves camelCase dynamic StyleX CSS custom properties across updates", async () => {
    let setColor!: (v: string | null) => void;

    const ui = render(() => {
      const color = atom<string | null>("tomato");
      setColor = (v) => color.set(v);

      return <Button {...stylex.props(dynamicStyle(color()))}>Dynamic</Button>;
    });

    await ui.settled();
    const button = ui.query<HTMLButtonElement>("button");
    expect(button?.style.getPropertyValue("--x-backgroundColor")).toBe(
      "tomato"
    );
    expect(button?.style.getPropertyValue("--x-background-color")).toBe("");

    setColor("rebeccapurple");
    await ui.settled();
    expect(button?.style.getPropertyValue("--x-backgroundColor")).toBe(
      "rebeccapurple"
    );

    setColor(null);
    await ui.settled();
    expect(button?.style.getPropertyValue("--x-backgroundColor")).toBe("");
    ui.unmount();
  });

  test("dynamic StyleX vars on a dialog coexist with imperative core popover & styles", async () => {
    let setAccent!: (v: string) => void;

    const ui = render(() => {
      const accent = atom("coral");
      setAccent = (v) => accent.set(v);

      return (
        <Dialog defaultOpen>
          <DialogContent {...stylex.props(dynamicDialog(accent()))}>
            <DialogTitle>Styled dialog</DialogTitle>
          </DialogContent>
        </Dialog>
      );
    });

    await ui.settled();
    const content = ui.query<HTMLElement>("[data-slot=dialog-content]");

    if (!content) {
      throw new Error("missing dialog content");
    }

    content.setAttribute("popover", "manual");
    content.style.setProperty("--dialog-stack", "0");
    expect(content.style.getPropertyValue("--x-borderColor")).toBe("coral");

    setAccent("teal");
    await ui.settled();
    expect(content.getAttribute("popover")).toBe("manual");
    expect(content.style.getPropertyValue("--dialog-stack")).toBe("0");
    expect(content.style.getPropertyValue("--x-borderColor")).toBe("teal");
    ui.unmount();
  });
});
