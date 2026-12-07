// Checkbox (port of `@ui-sdk/solid`'s `checkbox`).
import {
  checkbox,
  checkboxGroup as checkboxGroupPrimitive,
} from "@ui-sdk/core/checkbox";
import type {
  CheckboxGroupController,
  CheckboxGroupOptions,
  CheckboxGroupState,
  CheckboxOptions,
  CheckboxState,
} from "@ui-sdk/core/checkbox";
import { createContext, context } from "ilha";

import { FieldContext, joinField, useFieldControl } from "./field-context.ts";
import type { FieldContextValue, ButtonControlProps } from "./field-context.ts";
import {
  createParts,
  omit,
  provided,
  usePart,
  usePrimitive,
} from "./primitive.ts";
import type { PartProps, PrimitiveHandle } from "./primitive.ts";

const parts = createParts(checkbox, { indicator: "span" });

// The group's own context, so a checkbox can join a group without bundling it.
// A controlled `value` reaches checkboxes from the props, in the flush it changes.
const CheckboxGroupContext = createContext<{
  handle: PrimitiveHandle<typeof checkboxGroupPrimitive>;
  value: () => readonly string[] | undefined;
} | null>(null);

// The field the group joined, so a checkbox joins only a field of its own.
const GroupFieldContext = createContext<FieldContextValue | null>(null);

/**
 * The control and the hidden native input that takes part in the form.
 * @stable
 */
function Checkbox(
  props: Omit<CheckboxOptions, "group"> & ButtonControlProps<CheckboxState>
) {
  const group = context(CheckboxGroupContext)();
  // A checkbox in a field of its own is that field's control. In the group's field, the group is.
  const nearest = context(FieldContext)();
  const groupField = context(GroupFieldContext)();

  const fieldControl =
    nearest && !(group && nearest === groupField) ? useFieldControl() : null;

  // Made once. A new function on each options run hands the options over again
  // in the group's own update, and the parent checkbox then shows stale state.
  const groupApi = group ? () => group.handle.api : undefined;
  // A controlled `value` reaches checkboxes from the props, in the flush it
  // changes. Copied: core reads the array across flushes, and `undefined`
  // (uncontrolled) must stay `undefined`, since core treats `[]` as "none pressed".
  const groupValue = group?.value();
  const handle = usePrimitive(checkbox, () => ({
    checked: props.checked,
    controller: props.controller,
    debug: props.debug,
    defaultChecked: props.defaultChecked,
    disabled: props.disabled || fieldControl?.disabled(),
    form: props.form,
    group: groupApi,
    groupValue: groupValue === undefined ? undefined : [...groupValue],
    name: props.name ?? (group ? undefined : fieldControl?.name()),
    onCheckedChange: props.onCheckedChange,
    parent: props.parent,
    readOnly: props.readOnly,
    required: props.required,
    value: props.value,
  }));

  const rest = omit(
    props,
    "checked",
    "defaultChecked",
    "onCheckedChange",
    "disabled",
    "readOnly",
    "required",
    "name",
    "value",
    "form",
    "parent",
    "controller",
    "debug"
  );

  const input = handle.slot("input");

  return (
    <>
      {usePart(
        handle,
        "root",
        undefined,
        joinField(fieldControl, rest, "button"),
        "button"
      )}
      <input {...input} />
    </>
  );
}

/**
 * The check inside the checkbox. Rendered while it's checked or indeterminate, or always with `keepMounted`.
 * @stable
 */
const CheckboxIndicator = parts.Indicator;

/**
 * Checkboxes that share a name and a list of checked values. The group, not
 * each checkbox, sits in a field.
 * `T` is inferred from `value`, `defaultValue` or `onValueChange`.
 * @stable
 */
function CheckboxGroup<T extends string = string>(
  props: CheckboxGroupOptions<T> &
    Omit<PartProps<"div", CheckboxGroupState>, "onChange" | "onSelect">
) {
  const field = useFieldControl();

  const group = usePrimitive(checkboxGroupPrimitive, () => ({
    allValues: props.allValues,
    controller: props.controller as CheckboxGroupController | undefined,
    debug: props.debug,
    defaultValue: props.defaultValue,
    disabled: props.disabled || field?.disabled(),
    form: props.form,
    name: props.name ?? field?.name(),
    onValueChange: props.onValueChange as CheckboxGroupOptions["onValueChange"],
    readOnly: props.readOnly,
    required: props.required,
    value: props.value,
  }));

  const rest = omit(
    props,
    "value",
    "defaultValue",
    "onValueChange",
    "allValues",
    "readOnly",
    "disabled",
    "required",
    "name",
    "form",
    "controller",
    "debug"
  );

  return provided(
    <CheckboxGroupContext.Provider
      value={{ handle: group, value: () => props.value }}
    >
      <GroupFieldContext.Provider value={context(FieldContext)()}>
        {usePart(
          group,
          "group",
          undefined,
          joinField(field, rest, "div"),
          "div"
        )}
        {usePart(group, "group-input", undefined, {}, "input")}
      </GroupFieldContext.Provider>
    </CheckboxGroupContext.Provider>
  );
}

export {
  createCheckboxController,
  createCheckboxGroupController,
} from "@ui-sdk/core/checkbox";

export type {
  CheckboxApi,
  CheckboxChangeOptions,
  CheckboxCheckedChangeReason,
  CheckboxController,
  CheckboxGroupApi,
  CheckboxGroupChangeOptions,
  CheckboxGroupController,
  CheckboxGroupOptions,
  CheckboxGroupPrimitive,
  CheckboxGroupState,
  CheckboxGroupValueChangeReason,
  CheckboxIndicatorProps,
  CheckboxIndicatorState,
  CheckboxOptions,
  CheckboxPrimitive,
  CheckboxState,
  CheckedState,
} from "@ui-sdk/core/checkbox";

export { Checkbox, CheckboxGroup, CheckboxIndicator };
