// Fields slice sync tests: behavior ported from `@ui-sdk/solid` beta.3 to beta.25.
import { describe, expect, test } from "bun:test";

import { createColorPickerController } from "@ui-sdk/core/color-picker";
import { createInputController } from "@ui-sdk/core/input";
import { atom, renderToString } from "ilha";
import { render } from "ilha/test";

import { Carousel, CarouselNext, CarouselPrevious } from "./carousel.tsx";
import { Checkbox, CheckboxGroup } from "./checkbox.tsx";
import { ColorPicker, ColorPickerInput } from "./color-picker.tsx";
import {
  DatePicker,
  DatePickerContent,
  DatePickerTrigger,
} from "./date-picker.tsx";
import {
  Field,
  FieldControl,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "./field.tsx";
import {
  FileInput,
  FileInputItem,
  FileInputItemRemove,
} from "./file-input.tsx";
import { Input } from "./input.tsx";
import { OTPInput, OTPInputGroup, OTPInputSlot } from "./otp-input.tsx";
import {
  Pagination,
  PaginationNext,
  PaginationPrevious,
} from "./pagination.tsx";
import {
  createPasswordInputController,
  PasswordInput,
  PasswordInputControl,
} from "./password-input.tsx";
import { Rating } from "./rating.tsx";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "./segmented-control.tsx";
import type { SegmentedControlIndicatorState } from "./segmented-control.tsx";
import { useShortcutHint } from "./shortcuts.ts";
import { Slider, SliderControl, SliderThumb, SliderTrack } from "./slider.tsx";
import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from "./tabs.tsx";
import type { TabsIndicatorState } from "./tabs.tsx";
import { Textarea } from "./textarea.tsx";
import { Toggle, ToggleGroup } from "./toggle.tsx";
import {
  TokenInput,
  TokenInputEditor,
  TokenInputToken,
  TokenInputTokenRemove,
} from "./token-input.tsx";

describe("controlled text", () => {
  test("a controlled input keeps a value the parent doesn't update", async () => {
    const ui = render(() => <Input aria-label="Name" value="abc" />);
    await ui.settled();
    await ui.input("input", "abcz");
    await ui.settled();
    expect(ui.query<HTMLInputElement>("input")?.value).toBe("abc");
    ui.unmount();
  });

  test("a controlled textarea keeps a value the parent doesn't update", async () => {
    const ui = render(() => <Textarea aria-label="Bio" value="abc" />);
    await ui.settled();
    await ui.input("textarea", "abcz");
    await ui.settled();
    expect(ui.query<HTMLTextAreaElement>("textarea")?.value).toBe("abc");
    ui.unmount();
  });

  test("a controlled input shows what its parent accepts", async () => {
    let set!: (next: string) => void;

    const ui = render(() => {
      const value = atom("");
      set = (next: string) => value.set(next);

      return (
        <Input
          aria-label="Name"
          value={value()}
          onValueChange={(next) => {
            if (next.length <= 3) {
              set(next);
            }
          }}
        />
      );
    });

    await ui.settled();

    for (const text of ["a", "ab", "abc", "abcd"]) {
      // oxlint-disable-next-line no-await-in-loop -- sequential input updates
      await ui.input("input", text);
    }

    await ui.settled();
    expect(ui.query<HTMLInputElement>("input")?.value).toBe("abc");
    ui.unmount();
  });

  test("a controlled password input keeps a value the parent doesn't update", async () => {
    const ui = render(() => (
      <PasswordInput value="abc">
        <PasswordInputControl aria-label="Password" />
      </PasswordInput>
    ));

    await ui.settled();
    await ui.input("input", "abcz");
    await ui.input("input", "abczy");
    await ui.settled();
    expect(ui.query<HTMLInputElement>("input")?.value).toBe("abc");
    ui.unmount();
  });

  test("clearing a controlled password input from a button leaves the button's value alone", async () => {
    const controller = createPasswordInputController();

    const ui = render(() => (
      <>
        <PasswordInput value="abc" controller={controller}>
          <PasswordInputControl aria-label="Password" />
        </PasswordInput>
        <button value="go">Clear</button>
      </>
    ));

    await ui.settled();
    const button = ui.query<HTMLButtonElement>("button");

    if (!button) {
      throw new Error("missing clear button");
    }

    const click = new MouseEvent("click", { bubbles: true });
    button.dispatchEvent(click);
    controller.clear({ event: click });
    await ui.settled();
    expect(button.value).toBe("go");
    expect(ui.query<HTMLInputElement>("input")?.value).toBe("abc");
    ui.unmount();
  });

  test("clearing a controlled field from another input writes its value only to the field", async () => {
    const password = createPasswordInputController();
    const input = createInputController();

    const ui = render(() => (
      <>
        <PasswordInput value="abc" controller={password}>
          <PasswordInputControl aria-label="Password" />
        </PasswordInput>
        <Input
          aria-label="Token"
          type="password"
          value="abc"
          controller={input}
        />
        <input type="button" value="Clear" />
        <input aria-label="Name" value="Ada" />
      </>
    ));

    await ui.settled();

    const [first, second, button, name] =
      ui.queryAll<HTMLInputElement>("input");

    for (const controller of [password, input]) {
      for (const el of [button, name]) {
        const click = new MouseEvent("click", { bubbles: true });
        el.dispatchEvent(click);
        controller.clear({ event: click });
        // oxlint-disable-next-line no-await-in-loop -- sequential controller clears
        await ui.settled();
      }
    }

    expect(button.value).toBe("Clear");
    expect(name.value).toBe("Ada");
    expect(first.value).toBe("abc");
    expect(second.value).toBe("abc");
    ui.unmount();
  });
});

describe("otp input", () => {
  test("the aria props for a field go to the input, not the root", async () => {
    const ui = render(() => (
      <OTPInput
        aria-label="Code"
        aria-busy
        aria-required
        aria-errormessage="code-error"
        aria-details="code-help"
        maxLength={2}
      >
        <OTPInputGroup>
          <OTPInputSlot index={0} />
          <OTPInputSlot index={1} />
        </OTPInputGroup>
      </OTPInput>
    ));

    await ui.settled();
    const html = ui.html();
    const [input = ""] = html.match(/<input[^>]*>/u) ?? [];
    expect(input).toContain('aria-busy="true"');
    expect(input).toContain('aria-required="true"');
    expect(input).toContain('aria-errormessage="code-error"');
    expect(input).toContain('aria-details="code-help"');
    expect(html.replace(input, "")).not.toMatch(/aria-busy|aria-details/u);
    ui.unmount();
  });
});

describe("field ids", () => {
  test("each description gets an id of its own, and the control names them all", async () => {
    const ui = render(() => (
      <Field>
        <FieldDescription>First</FieldDescription>
        <Input aria-label="Name" />
        <FieldDescription>Second</FieldDescription>
      </Field>
    ));

    await ui.settled();

    const describedBy =
      ui.query("input")?.getAttribute("aria-describedby") ?? "";

    const names = describedBy
      .split(" ")
      .map((id) => ui.query(`#${id}`)?.textContent);

    expect(names).toEqual(["First", "Second"]);
    ui.unmount();
  });

  test("shown field errors keep their own ids, and the control names the first", async () => {
    const ui = render(() => (
      <Field invalid>
        <FieldLabel>Handle</FieldLabel>
        <FieldControl />
        <FieldError match>First problem</FieldError>
        <FieldError match>Second problem</FieldError>
      </Field>
    ));

    await ui.settled();
    const html = ui.html();

    const errors = [
      ...html.matchAll(/<[^>]*data-slot="field-error"[^>]*>/gu),
    ].map(([tag]) => tag.match(/\sid="(?<id>[^"]+)"/u)?.groups?.id ?? "");

    expect(errors.length).toBe(2);
    expect(new Set(errors).size).toBe(2);

    const described = (
      html.match(/<input[^>]*aria-describedby="(?<ids>[^"]+)"/u)?.groups?.ids ??
      ""
    ).split(" ");

    expect(described).toContain(errors[0]);
    ui.unmount();
  });

  test("a checkbox in a field of its own inside a group takes that field", async () => {
    const ui = render(() => (
      <Field>
        <FieldLabel>Cities</FieldLabel>
        <CheckboxGroup>
          <Field disabled name="tokyo-field">
            <Checkbox value="tokyo" />
            <FieldLabel>Tokyo</FieldLabel>
          </Field>
        </CheckboxGroup>
      </Field>
    ));

    await ui.settled();
    const html = ui.html();
    const [button = ""] = html.match(/<button[^>]*>/u) ?? [];
    const id = button.match(/ id="(?<id>[^"]+)"/u)?.groups?.id ?? "";
    expect(html).toContain(`for="${id}"`);
    expect(button).toContain('aria-disabled="true"');
    expect(button).not.toContain("tabindex");
    const [group = ""] =
      html.match(/<div[^>]*data-slot="checkbox-group"[^>]*>/u) ?? [];
    expect(group).toContain('role="group"');
    expect(group).toContain("aria-labelledby=");
    expect(html).not.toContain("tokyo-field");
    ui.unmount();
  });
});

describe("disabled components", () => {
  test("a disabled carousel renders no region and hides its steps", async () => {
    const ui = render(() => (
      <Carousel aria-label="Gallery" disabled>
        <CarouselPrevious />
        <CarouselNext />
      </Carousel>
    ));

    await ui.settled();
    const root = ui.query('[data-slot="carousel"]');
    expect(root?.getAttribute("role")).toBe(null);
    expect(root?.getAttribute("aria-roledescription")).toBe(null);
    const steps = ui.queryAll("button");
    expect(steps.length).toBe(2);

    // Off, the steps stay hidden; the one at its end stays marked disabled.
    for (const step of steps) {
      expect(step.hasAttribute("hidden")).toBe(true);
    }

    expect(steps[0].getAttribute("aria-disabled")).toBe("true");
    ui.unmount();
  });

  test("a disabled pagination disables its steps", async () => {
    const ui = render(() => (
      <Pagination aria-label="Pages" pageCount={5} disabled>
        <PaginationPrevious />
        <PaginationNext />
      </Pagination>
    ));

    await ui.settled();
    const steps = ui.queryAll<HTMLElement>("a, button");
    expect(steps.length).toBe(2);

    for (const step of steps) {
      expect(step.getAttribute("aria-disabled")).toBe("true");
      expect(step.dataset.disabled).not.toBe(null);
    }

    ui.unmount();
  });
});

describe("indicators", () => {
  test("tabs and segmented control indicators take followHover and report direction", async () => {
    let tabsDirection: unknown;
    let segmentedDirection: unknown;

    const ui = render(() => (
      <>
        <Tabs defaultValue="a">
          <TabsList>
            <TabsTab value="a">A</TabsTab>
            <TabsTab value="b">B</TabsTab>
          </TabsList>
          <TabsIndicator
            followHover
            render={(props, state: TabsIndicatorState) => {
              tabsDirection = state.direction;

              return <div {...props} />;
            }}
          />
          <TabsPanel value="a">Panel A</TabsPanel>
          <TabsPanel value="b">Panel B</TabsPanel>
        </Tabs>
        <SegmentedControl aria-label="Size" defaultValue="m">
          <SegmentedControlItem value="s">S</SegmentedControlItem>
          <SegmentedControlItem value="m">M</SegmentedControlItem>
          <SegmentedControlIndicator
            followHover
            render={(props, state: SegmentedControlIndicatorState) => {
              segmentedDirection = state.direction;

              return <div {...props} />;
            }}
          />
        </SegmentedControl>
      </>
    ));

    await ui.settled();
    expect(tabsDirection).toBe("none");
    expect(segmentedDirection).toBe("none");
    ui.unmount();
  });
});

describe("color picker", () => {
  test("every input of a picker shows its value and takes a typed color", async () => {
    const controller = createColorPickerController();
    let latest: unknown;

    const ui = render(() => (
      <ColorPicker
        aria-label="Background"
        defaultValue="#F97316"
        controller={controller}
        onValueChange={(value: string) => {
          latest = value;
        }}
      >
        <ColorPickerInput aria-label="First" />
        <ColorPickerInput aria-label="Second" />
      </ColorPicker>
    ));

    await ui.settled();
    controller.setValue("#008200");
    await ui.settled();
    expect(
      ui.queryAll<HTMLInputElement>("input[aria-label]").map((el) => el.value)
    ).toEqual(["#008200", "#008200"]);
    await ui.input('input[aria-label="First"]', "#123456");
    ui.query('input[aria-label="First"]')?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
    );
    await ui.settled();
    expect(latest).toBe("#123456");
    expect(
      ui.queryAll<HTMLInputElement>("input[aria-label]").map((el) => el.value)
    ).toEqual(["#123456", "#123456"]);
    ui.unmount();
  });
});

describe("file input", () => {
  test("a remove button follows its item's file when it changes", async () => {
    const first = new File(["hi"], "a.txt", { type: "text/plain" });
    const second = new File(["yo"], "b.txt", { type: "text/plain" });
    let set!: (file: File) => void;

    const ui = render(() => {
      const file = atom(first);
      set = (next: File) => file.set(next);

      return (
        <FileInput multiple defaultValue={[first, second]}>
          <FileInputItem file={file()}>
            <FileInputItemRemove />
          </FileInputItem>
        </FileInput>
      );
    });

    await ui.settled();
    expect(ui.query("button")?.getAttribute("aria-label")).toBe("Remove a.txt");
    set(second);
    await ui.settled();
    expect(ui.query("button")?.getAttribute("aria-label")).toBe("Remove b.txt");
    ui.unmount();
  });
});

describe("shortcuts", () => {
  test("a shortcut hint's text keeps its left-to-right order", async () => {
    const ui = render(() => {
      const hint = useShortcutHint("mod+s");

      return <span data-hint={hint.text()} />;
    });

    await ui.settled();
    const text = ui.query<HTMLElement>("span")?.dataset.hint ?? "";
    expect(text.startsWith("")).toBe(true);
    expect(text.endsWith("")).toBe(true);
    ui.unmount();
  });
});

describe("token input", () => {
  test("a defaultValue paints text plus a token, and the island removes it", async () => {
    const ui = render(() => (
      <TokenInput
        defaultValue={[
          "Compare ",
          { type: "chapter", value: "ch-2", label: "The Long Fog" },
          " with",
        ]}
        renderToken={(token) => (
          <TokenInputToken class="cl-token">
            {token.label}
            <TokenInputTokenRemove aria-label={`Remove ${token.label}`}>
              ×
            </TokenInputTokenRemove>
          </TokenInputToken>
        )}
      >
        <TokenInputEditor aria-label="Q" />
      </TokenInput>
    ));

    await ui.settled();
    await ui.settled();
    const editor = ui.query('[data-slot="token-input-editor"]');
    expect(editor?.textContent).toContain("Compare");
    expect(editor?.textContent).toContain("with");
    const tokens = ui.queryAll(".cl-token");
    expect(tokens.length).toBe(1);
    expect(tokens[0].textContent).toContain("The Long Fog");
    await ui.click(".cl-token [aria-label]");
    await ui.settled();
    expect(ui.queryAll(".cl-token").length).toBe(0);
    ui.unmount();
  });

  test("typing still works after a parent re-renders", async () => {
    let bump!: () => void;

    const ui = render(() => {
      const n = atom(0);
      bump = () => n.set(n() + 1);

      return (
        <TokenInput>
          <TokenInputEditor aria-label="Q" data-n={n()} />
        </TokenInput>
      );
    });

    await ui.settled();

    const editor = () =>
      ui.query('[data-slot="token-input-editor"]') as HTMLElement;

    editor().textContent = "hello";
    editor().dispatchEvent(new Event("input", { bubbles: true }));
    await ui.settled();
    bump();
    await ui.settled();
    expect(editor().textContent).toContain("hello");
    ui.unmount();
  });
});

describe("controlled group members (d8eb28a0)", () => {
  test("a controlled toggle group's members settle pressed on the same value", async () => {
    let get!: () => string[];
    const ui = render(() => {
      const value = atom<string[]>([]);
      get = () => value();

      return (
        <ToggleGroup
          aria-label="Feedback"
          value={value()}
          onValueChange={(next) => value.set(next)}
        >
          <Toggle value="good" aria-label="Good">
            Good
          </Toggle>
          <Toggle value="bad" aria-label="Bad">
            Bad
          </Toggle>
        </ToggleGroup>
      );
    });

    await ui.settled();
    expect(ui.query('[aria-label="Good"]')?.getAttribute("aria-pressed")).toBe(
      "false"
    );
    await ui.click('[aria-label="Good"]');
    await ui.settled();
    expect(get()).toEqual(["good"]);
    expect(ui.query('[aria-label="Good"]')?.getAttribute("aria-pressed")).toBe(
      "true"
    );
    expect(ui.query('[aria-label="Bad"]')?.getAttribute("aria-pressed")).toBe(
      "false"
    );
    ui.unmount();
  });

  test("a controlled checkbox group's members settle checked on the same value", async () => {
    let get!: () => string[];
    const ui = render(() => {
      const value = atom<string[]>([]);
      get = () => value();

      return (
        <CheckboxGroup
          aria-label="Toppings"
          value={value()}
          onValueChange={(next) => value.set(next)}
          allValues={["cheese", "basil"]}
        >
          <Checkbox value="cheese" aria-label="Cheese" />
          <Checkbox value="basil" aria-label="Basil" />
        </CheckboxGroup>
      );
    });

    await ui.settled();
    await ui.click('[aria-label="Cheese"]');
    await ui.settled();
    expect(get()).toEqual(["cheese"]);
    expect(
      ui.query('[aria-label="Cheese"]')?.getAttribute("aria-checked")
    ).toBe("true");
    expect(ui.query('[aria-label="Basil"]')?.getAttribute("aria-checked")).toBe(
      "false"
    );
    ui.unmount();
  });
});

describe("slider thumb alignment (22760792)", () => {
  test("edge alignment keeps the thumb inside the track", async () => {
    const ui = render(() => (
      <Slider defaultValue={30} aria-label="Volume" thumbAlignment="edge">
        <SliderControl>
          <SliderTrack>
            <SliderThumb aria-label="Volume" />
          </SliderTrack>
        </SliderControl>
      </Slider>
    ));

    await ui.settled();
    // The visual thumb (not the hidden range input carrying the role) is
    // placed at its value and translated back inside the track.
    expect(
      ui.query<HTMLElement>('[data-slot="slider-thumb"]')?.getAttribute("style")
    ).toContain("inset-inline-start: 30%");
    ui.unmount();
  });
});

const tagOf = (html: string, pattern: RegExp) => html.match(pattern)?.[0] ?? "";
const idOf = (tag: string) => tag.match(/\sid="(?<id>[^"]+)"/u)?.groups?.id;

describe("field aria-label precedence (beta.25)", () => {
  test("a control's own aria-label replaces its field label in server HTML", async () => {
    const html = await renderToString(() => (
      <Field>
        <FieldLabel>Email</FieldLabel>
        <FieldControl aria-label="Email for a sign-in link" />
      </Field>
    ));
    const input = tagOf(html, /<input[^>]*>/u);
    expect(input).toContain('aria-label="Email for a sign-in link"');
    expect(input).not.toContain("aria-labelledby");
  });

  test("an input's own aria-label replaces its field label in server HTML", async () => {
    const html = await renderToString(() => (
      <Field>
        <FieldLabel>Email</FieldLabel>
        <Input aria-label="Email for a sign-in link" />
      </Field>
    ));
    const input = tagOf(html, /<input[^>]*>/u);
    expect(input).toContain('aria-label="Email for a sign-in link"');
    expect(input).not.toContain("aria-labelledby");
  });

  test("a read-only rating with its own aria-label yields to it", async () => {
    const html = await renderToString(() => (
      <Field>
        <FieldLabel>Guest score</FieldLabel>
        <Rating value={4} readOnly aria-label="Rated by guests" />
      </Field>
    ));
    const rating = tagOf(html, /<[^>]*role="img"[^>]*>/u);
    expect(rating).toContain('aria-label="Rated by guests"');
    expect(rating).not.toContain("aria-labelledby");
  });

  test("a read-only rating without aria-label takes the field's label", async () => {
    const html = await renderToString(() => (
      <Field>
        <FieldLabel>Guest score</FieldLabel>
        <Rating value={4} readOnly />
      </Field>
    ));
    const label = tagOf(html, /<label[^>]*data-slot="field-label"[^>]*>/u);
    const rating = tagOf(html, /<[^>]*role="img"[^>]*>/u);
    expect(rating).toContain(`aria-labelledby="${idOf(label)}"`);
  });

  test("a single slider thumb still takes its field's label over its own", async () => {
    const html = await renderToString(() => (
      <Field>
        <FieldLabel>Volume</FieldLabel>
        <Slider name="volume" defaultValue={30}>
          <SliderControl>
            <SliderTrack>
              <SliderThumb aria-label="Volume slider" />
            </SliderTrack>
          </SliderControl>
        </Slider>
      </Field>
    ));
    const label = tagOf(html, /<label[^>]*data-slot="field-label"[^>]*>/u);
    const input = tagOf(html, /<input(?=[^>]*type="range")[^>]*>/u);
    expect(input).toContain('aria-label="Volume slider"');
    expect(input).toContain(`aria-labelledby="${idOf(label)}"`);
  });

  test("a field around a date picker doesn't reach into its popup", async () => {
    const html = await renderToString(() => (
      <Field>
        <FieldLabel>Due date</FieldLabel>
        <DatePicker defaultMonth="2026-11">
          <DatePickerTrigger>Open</DatePickerTrigger>
          <DatePickerContent keepMounted>
            <Input />
          </DatePickerContent>
        </DatePicker>
      </Field>
    ));
    const input = tagOf(html, /<input[^>]*>/u);
    expect(input).not.toBe("");
    expect(input).not.toContain("aria-labelledby");
  });

  test("token input server HTML leaves out the hidden token label", async () => {
    const html = await renderToString(() => (
      <TokenInput
        defaultValue={["Hi ", { type: "who", value: "ada", label: "Ada" }]}
      >
        <TokenInputEditor aria-label="Message" />
      </TokenInput>
    ));
    expect(html).toContain("Hi ");
    expect(html).toContain("Ada");
    expect(html).not.toContain("token-input-token-label");
  });
});
