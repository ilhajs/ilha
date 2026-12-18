// @jsxImportSource ilha
import { describe, expect, it } from "bun:test";

import * as stylex from "@stylexjs/stylex";
import { render } from "ilha/test";

import { Button } from "./button.tsx";
import { Input } from "./input.tsx";
import { PasswordInput, PasswordInputControl } from "./password-input.tsx";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "./segmented-control.tsx";
import { Slider } from "./slider.tsx";
import { Switch, SwitchThumb } from "./switch.tsx";
import { Textarea } from "./textarea.tsx";

const compiledStyle = {
  $$css: true,
  color: "x1color",
} as unknown as stylex.StyleXStyles;

const readInputSelection = (event: Event) => event.currentTarget;

const TypeAnchors = () => {
  const okInputSelect = <Input onSelect={readInputSelection} />;
  const okTextareaSelect = <Textarea onSelect={readInputSelection} />;
  const okPasswordSelect = (
    <PasswordInput>
      <PasswordInputControl onSelect={readInputSelection} />
    </PasswordInput>
  );

  const okButton = (
    <Button
      class={(state) => (state.disabled ? "is-disabled" : "is-active")}
      {...stylex.attrs(compiledStyle)}
    >
      Save
    </Button>
  );

  const okSwitch = (
    <Switch
      defaultChecked
      class={(state) => {
        const checked: boolean = state.checked;

        return checked ? "on" : "off";
      }}
    >
      <SwitchThumb {...stylex.attrs(compiledStyle)} />
    </Switch>
  );

  const okSegmented = (
    <SegmentedControl orientation="horizontal" defaultValue="light">
      <SegmentedControlItem value="light">Light</SegmentedControlItem>
      <SegmentedControlItem value="dark">Dark</SegmentedControlItem>
    </SegmentedControl>
  );

  const badSwitch = (
    // @ts-expect-error -- checked must be boolean
    <Switch checked="yes" />
  );

  const badSegmented = (
    // @ts-expect-error -- orientation must be "horizontal" | "vertical"
    <SegmentedControl orientation="diagonal">
      <SegmentedControlItem value="a">A</SegmentedControlItem>
    </SegmentedControl>
  );

  const badSlider = (
    // @ts-expect-error -- min must be a number
    <Slider min="zero" />
  );

  return [
    okButton,
    okInputSelect,
    okPasswordSelect,
    okSwitch,
    okSegmented,
    okTextareaSelect,
    badSwitch,
    badSegmented,
    badSlider,
  ];
};

void TypeAnchors;

describe("types", () => {
  it("smoke renders typed @ilha/ui-sdk components", async () => {
    const ui = render(() => (
      <Switch defaultChecked {...stylex.attrs(compiledStyle)}>
        <SwitchThumb />
      </Switch>
    ));

    await ui.settled();
    expect(ui.query("button")?.getAttribute("aria-checked")).toBe("true");
    ui.unmount();
  });
});
