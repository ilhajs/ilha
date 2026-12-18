// Date picker (port of `@ui-sdk/solid`'s `date-picker`).
//
// The popup renders inline, in place, while its slot is present: Ilha has no
// portal, so a second island (and its broken context/atoms) is out. The
// `container` option is accepted and ignored for the same reason, and the
// sheet-positioning viewport wrapper is skipped. Ancestor overflow or
// stacking contexts clip it; that is the documented tradeoff.
//
// Named-export nuance: the Calendar parts (`CalendarGrid`, `CalendarHeading`,
// …) and the `DateMatcher`/`DateMatchers`/`ISOMonth` types already reach the
// barrel through `calendar`, so this module imports them for its own default
// content but does not re-export them — only `DatePicker`-prefixed types.
import { datePicker as datePickerPrimitive } from "@ui-sdk/core/date-picker";
import type {
  DatePickerContentProps,
  DatePickerContentState,
  DatePickerHintState,
  DatePickerInputProps,
  DatePickerInputState,
  DatePickerOptions,
  DatePickerPresetState,
  DatePickerState,
  DatePickerTriggerState,
  DatePickerValue,
} from "@ui-sdk/core/date-picker";
import { context, createContext, h, untrack } from "ilha";
import type { JSX } from "ilha/jsx-runtime";

import { CalendarContext, monthCount } from "./calendar-context.ts";
import type { CalendarHandle } from "./calendar-context.ts";
import {
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
} from "./calendar.tsx";
import { FieldContext, joinField, useFieldControl } from "./field-context.ts";
import {
  noContainer,
  renderPopup,
  resolvePopupContainer,
  rootContainer,
  sheetViewport,
} from "./popup.ts";
import type { PopupContainer } from "./popup.ts";
import {
  childOf,
  createParts,
  omit,
  usePart,
  usePrimitive,
} from "./primitive.ts";
import type { PartProps, PrimitiveHandle } from "./primitive.ts";

const parts = createParts(datePickerPrimitive, {
  trigger: "button",
  hint: "span",
  clear: "button",
});

type DatePickerContextValue = PrimitiveHandle<typeof datePickerPrimitive> & {
  field: ReturnType<typeof useFieldControl>;
  // The root's `months`, which the content's default grids follow.
  months: () => number | undefined;
};

// Every Calendar part works inside the content: the picker's primitive has
// the same parts. The context is created locally (not exported: `calendar`
// owns the shared one) so the two modules never disagree.
const DatePickerContext = createContext<DatePickerContextValue | null>(null);
// Where the popup renders. Set on <DatePicker> or <DatePickerContent>.
const ContainerContext = createContext<{ container: () => PopupContainer }>({
  container: noContainer,
});

function useDatePicker(part: string) {
  const picker = context(DatePickerContext)();

  if (!picker) {
    throw new Error(`${part} must be used inside <DatePicker>.`);
  }

  return picker;
}

type ButtonProps<State> = Omit<
  PartProps<"button", State>,
  "value" | "defaultValue" | "onChange"
>;

// Core writes the text of the inputs itself, and the `value` in the
// attributes is where the text starts, for the server. On the client it
// becomes `defaultValue`, so re-renders never overwrite what was typed since.
function startingText(props: Record<string, any>) {
  const render = untrack(() => props.render);

  return {
    ...props,
    render: (merged: Record<string, any>, state: unknown) => {
      const element =
        typeof document === "undefined"
          ? merged
          : { ...omit(merged, "value"), defaultValue: merged.value };

      if (typeof render === "function") {
        return render(element, state);
      }

      return h("input", element);
    },
  };
}

/**
 * The root, and the hidden inputs that submit ISO dates. Without children it
 * renders an input, or two in range mode, the trigger and the popup.
 * @stable
 */
function DatePicker(
  props: DatePickerOptions &
    Omit<
      PartProps<"div", DatePickerState>,
      "defaultValue" | "onChange" | "onSelect"
    >
) {
  const field = useFieldControl();
  const outer = context(ContainerContext)();
  const container = rootContainer(props, outer?.container ?? noContainer);
  const picker = usePrimitive(datePickerPrimitive, () => ({
    mode: props.mode,
    value: props.value,
    defaultValue: props.defaultValue,
    onValueChange: props.onValueChange,
    month: props.month,
    defaultMonth: props.defaultMonth,
    onMonthChange: props.onMonthChange,
    open: props.open,
    defaultOpen: props.defaultOpen,
    onOpenChange: props.onOpenChange,
    onOpenChangeComplete: props.onOpenChangeComplete,
    closeOnSelect: props.closeOnSelect,
    presentation: props.presentation,
    dismissible: props.dismissible,
    onDismissAttempt: props.onDismissAttempt,
    min: props.min,
    max: props.max,
    unavailable: props.unavailable,
    disabled: props.disabled || field?.disabled(),
    readOnly: props.readOnly,
    months: props.months,
    pageBy: props.pageBy,
    locale: props.locale,
    weekStartsOn: props.weekStartsOn,
    weekdayFormat: props.weekdayFormat,
    monthFormat: props.monthFormat,
    fixedWeeks: props.fixedWeeks,
    showOutsideDays: props.showOutsideDays,
    today: props.today,
    timeZone: props.timeZone,
    minDays: props.minDays,
    maxDays: props.maxDays,
    allowUnavailable: props.allowUnavailable,
    name: props.name ?? field?.name(),
    startName: props.startName,
    endName: props.endName,
    form: props.form,
    required: props.required,
    controller: props.controller,
    debug: props.debug,
  }));

  const rest = omit(
    props,
    "mode",
    "value",
    "defaultValue",
    "onValueChange",
    "month",
    "defaultMonth",
    "onMonthChange",
    "open",
    "defaultOpen",
    "onOpenChange",
    "onOpenChangeComplete",
    "closeOnSelect",
    "presentation",
    "dismissible",
    "onDismissAttempt",
    "min",
    "max",
    "unavailable",
    "disabled",
    "readOnly",
    "months",
    "pageBy",
    "locale",
    "weekStartsOn",
    "weekdayFormat",
    "monthFormat",
    "fixedWeeks",
    "showOutsideDays",
    "today",
    "timeZone",
    "minDays",
    "maxDays",
    "allowUnavailable",
    "name",
    "startName",
    "endName",
    "form",
    "required",
    "container",
    "controller",
    "debug",
    "children"
  );

  // The handle with the field beside it. Its prototype keeps the handle's `state` getter live.
  const datePickerContext: DatePickerContextValue = Object.assign(
    Object.create(picker),
    {
      field,
      months: () => props.months,
    }
  );

  // Made in the body, as on the server, so hydration keys line up.
  const startInput = picker.slot("hidden-input", () => ({ id: "start" }));
  const endInput = picker.slot("hidden-input", () => ({
    end: true,
    id: "end",
  }));
  // The content, then the hidden inputs after it. `props.children` is read
  // once: every read of a JSX children getter makes the parts again.
  const children = childOf(props);

  const content = (current: DatePickerState) => {
    const range = current.mode === "range";

    // A hidden input renders only for an end that submits under a name.
    const submitsStart = range
      ? (props.startName ?? props.name ?? field?.name())
      : (props.name ?? field?.name());

    const submitsEnd = range && (props.endName ?? props.name ?? field?.name());

    let body: JSX.Element;

    if (children === undefined) {
      body = (
        <>
          <DatePickerInput />
          {range ? <DatePickerInput end /> : null}
          <DatePickerTrigger />
          <DatePickerContent />
        </>
      );
    } else if (typeof children === "function") {
      body = (children as (state: DatePickerState) => JSX.Element)(current);
    } else {
      body = children as JSX.Element;
    }

    return (
      <>
        {body}
        {submitsStart ? <input {...startInput} /> : null}
        {submitsEnd ? <input {...endInput} /> : null}
      </>
    );
  };

  return (
    <DatePickerContext.Provider value={datePickerContext}>
      {/* Every Calendar part works inside the content: the date picker's primitive has the same parts. */}
      <CalendarContext.Provider value={picker as unknown as CalendarHandle}>
        <ContainerContext.Provider value={container}>
          {usePart(
            picker,
            "root",
            undefined,
            { ...rest, children: content },
            "div"
          )}
        </ContainerContext.Provider>
      </CalendarContext.Provider>
    </DatePickerContext.Provider>
  );
}

/**
 * A text input that reads a date typed in the page's language on Enter or
 * blur. `end` makes it a range's end.
 * @stable
 */
function DatePickerInput(
  props: Omit<
    PartProps<"input", DatePickerInputState>,
    "value" | "defaultValue" | "children" | "readonly"
  > &
    DatePickerInputProps
) {
  const picker = useDatePicker("DatePickerInput");
  const part = () => ({ end: props.end, id: props.end ? "end" : "start" });
  const rest = startingText(omit(props, "end"));
  // Field names the first input.
  const field = props.end ? null : picker.field;

  return usePart(
    picker,
    "input",
    part,
    joinField(field, rest, "input"),
    "input"
  );
}

const calendarIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    aria-hidden="true"
  >
    <rect x="2" y="3" width="12" height="11" />
    <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" />
  </svg>
);

/**
 * Opens the calendar. Named "Choose date" and the date chosen; pass `aria-label` in another language.
 * @stable
 */
function DatePickerTrigger(props: PartProps<"button", DatePickerTriggerState>) {
  const children = childOf(props);

  return (
    <parts.Trigger {...props}>
      {(children ?? calendarIcon()) as JSX.Element}
    </parts.Trigger>
  );
}

/**
 * The popup. Without children it renders Previous, the heading, Next and a
 * grid for each month; every Calendar part works inside it.
 * Renders inline, in place, while present (no portal).
 * @stable
 */
function DatePickerContent(
  props: PartProps<"div", DatePickerContentState> & DatePickerContentProps
) {
  const picker = useDatePicker("DatePickerContent");
  const outer = context(ContainerContext)();
  const target = resolvePopupContainer(props, outer?.container ?? noContainer);
  const content = () => ({
    side: props.side,
    align: props.align,
    sideOffset: props.sideOffset,
    alignOffset: props.alignOffset,
    collisionPadding: props.collisionPadding,
    arrowPadding: props.arrowPadding,
    anchor: props.anchor,
    finalFocus: props.finalFocus,
    keepMounted: props.keepMounted,
  });

  const rest = omit(
    props,
    "side",
    "align",
    "sideOffset",
    "alignOffset",
    "collisionPadding",
    "arrowPadding",
    "anchor",
    "finalFocus",
    "keepMounted",
    "container"
  );

  const children = childOf(props);
  const count = monthCount(picker.months());

  const fallback = (
    <>
      <div>
        <CalendarPrevious />
        <CalendarHeading />
        <CalendarNext />
      </div>
      {Array.from({ length: count }, (_, offset) => (
        <CalendarGrid key={offset} offset={offset} />
      ))}
    </>
  );

  const body = {
    ...rest,
    get children() {
      return children ?? fallback;
    },
  };

  const open = picker.present("content", content);
  const element = usePart(picker, "content", content, body, "div");

  // Present, it renders into its container, in the viewport while it presents
  // as a sheet. A field around the date picker doesn't reach into it.
  return (
    <FieldContext.Provider value={null}>
      {open
        ? renderPopup(() => sheetViewport(picker, () => element), target)
        : null}
    </FieldContext.Provider>
  );
}

/**
 * The format to type, like "MM/DD/YYYY". The inputs are described by it.
 * @stable
 */
function DatePickerHint(props: PartProps<"span", DatePickerHintState>) {
  const children = childOf(props);

  const rest = {
    ...props,
    get children() {
      return children ?? ((state: DatePickerHintState) => state.placeholder);
    },
  };

  return <parts.Hint {...rest} />;
}

/**
 * Clears the value and focuses the input.
 * @stable
 */
const DatePickerClear = parts.Clear;

/**
 * Selects the value it holds, like the last 7 days.
 * @stable
 */
function DatePickerPreset(
  props: ButtonProps<DatePickerPresetState> & {
    /** The value it selects: an ISO date, or `[start, end]` in range mode. */
    value: DatePickerValue;
  }
) {
  // Keyed by its value, which may be a range.
  const part = () => ({ value: props.value, id: JSON.stringify(props.value) });

  return usePart(
    datePickerPrimitive,
    "preset",
    part,
    omit(props, "value"),
    "button"
  );
}

export { createDatePickerController } from "@ui-sdk/core/date-picker";

export type {
  DatePickerApi,
  DatePickerChangeOptions,
  DatePickerClearState,
  DatePickerContentProps,
  DatePickerContentState,
  DatePickerController,
  DatePickerDismissReason,
  DatePickerHintState,
  DatePickerInputProps,
  DatePickerInputState,
  DatePickerMode,
  DatePickerMonthChangeReason,
  DatePickerOpenChangeReason,
  DatePickerOptions,
  DatePickerPresetProps,
  DatePickerPresetState,
  DatePickerPrimitive,
  DatePickerState,
  DatePickerTriggerState,
  DatePickerValue,
  DatePickerValueChangeReason,
} from "@ui-sdk/core/date-picker";

export {
  DatePicker,
  DatePickerClear,
  DatePickerContent,
  DatePickerHint,
  DatePickerInput,
  DatePickerPreset,
  DatePickerTrigger,
};
