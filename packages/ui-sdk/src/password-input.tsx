// Password input (port of `@ui-sdk/solid`'s `password-input`).
//
// The value stays its author's: the field is a native controlled or
// uncontrolled input, while core only follows whether the password is shown.
import { passwordInput as passwordInputPrimitive } from "@ui-sdk/core/password-input";
import type {
  PasswordInputOptions,
  PasswordInputState,
} from "@ui-sdk/core/password-input";
import { atom, context, createContext } from "ilha";

import {
  joinField,
  useFieldControl,
  useFieldControlId,
} from "./field-context.ts";
import { createParts, omit, usePart, usePrimitive } from "./primitive.ts";
import type { PartProps } from "./primitive.ts";
import { keepControlled } from "./text-control.tsx";

// The field the control joins and the value it shows.
interface PasswordInputContextValue {
  field: ReturnType<typeof useFieldControl>;
  value: () => string | undefined;
  defaultValue: () => string | undefined;
}

const PasswordInputContext = createContext<PasswordInputContextValue | null>(
  null
);

const parts = createParts(passwordInputPrimitive, { toggle: "button" });

function usePasswordInput(part: string) {
  const passwordInput = context(PasswordInputContext)();

  if (!passwordInput) {
    throw new Error(`${part} must be used inside <PasswordInput>.`);
  }

  return passwordInput;
}

/**
 * Holds the field and its toggle. Presses on its own text and icons focus the field.
 * @stable
 */
function PasswordInput(
  props: PasswordInputOptions &
    Omit<
      PartProps<"div", PasswordInputState>,
      "defaultValue" | "onChange" | "onSelect"
    >
) {
  const field = useFieldControl();
  const controlId = useFieldControlId();

  // The value the parent holds now: re-renders land before the writeback
  // microtask, so the handler reads a cell the render refreshes, not the
  // render's own props. It goes back to the field, never to the change's
  // event target, which can be a button that cleared it.
  const heldBox = atom.lazy(
    () => ({ current: undefined as string | undefined }),
    {
      snapshot: false,
    }
  );

  const held = heldBox();
  held.current = props.value;

  const keep = keepControlled(
    () => held.current,
    () => passwordInput.api.internal.control(),
    () => props.onValueChange
  );

  const passwordInput = usePrimitive(passwordInputPrimitive, () => ({
    value: props.value,
    defaultValue: props.defaultValue,
    onValueChange: keep,
    visible: props.visible,
    defaultVisible: props.defaultVisible,
    onVisibleChange: props.onVisibleChange,
    autoComplete: props.autoComplete,
    name: props.name ?? field?.name(),
    form: props.form,
    required: props.required,
    disabled: props.disabled || field?.disabled(),
    readOnly: props.readOnly,
    controller: props.controller,
    debug: props.debug,
    controlId,
  }));

  const rest = omit(
    props,
    "value",
    "defaultValue",
    "onValueChange",
    "visible",
    "defaultVisible",
    "onVisibleChange",
    "autoComplete",
    "name",
    "form",
    "required",
    "disabled",
    "readOnly",
    "controller",
    "debug"
  );

  const passwordInputContext: PasswordInputContextValue = {
    field,
    value: () => props.value,
    defaultValue: () => props.defaultValue,
  };

  return (
    <PasswordInputContext.Provider value={passwordInputContext}>
      {usePart(passwordInput, "root", undefined, rest, "div")}
    </PasswordInputContext.Provider>
  );
}

// A controlled value stays the live `value`; an uncontrolled one becomes
// `defaultValue`, so re-renders never overwrite what the user typed since. On
// the server, which only knows attributes, it is the `value` attribute.
function valued(value: string | undefined, defaultValue: string | undefined) {
  if (typeof document === "undefined") {
    return { value: value ?? defaultValue };
  }

  return value === undefined ? { defaultValue } : { value };
}

/**
 * The native <input>. Its type follows whether the password is shown, and
 * form attributes come from <PasswordInput>.
 * @stable
 */
function PasswordInputControl(
  props: Omit<
    PartProps<"input", PasswordInputState>,
    | "value"
    | "defaultValue"
    | "children"
    | "type"
    | "name"
    | "form"
    | "required"
    | "disabled"
    | "readonly"
    | "autocomplete"
    | "onSelect"
  >
) {
  const passwordInput = usePasswordInput("PasswordInputControl");

  // The value stays its author's, so the field is a native controlled or uncontrolled input.
  const control = {
    ...props,
    ...valued(passwordInput.value(), passwordInput.defaultValue()),
  };

  return usePart(
    passwordInputPrimitive,
    "control",
    () => ({ id: props.id as string | undefined }),
    joinField(passwordInput.field, control, "input"),
    "input"
  );
}

/**
 * Shows and hides the password. Name it by what it does, like "Show password":
 * it's a toggle button, and `aria-pressed` says whether the password is shown.
 * @stable
 */
const PasswordInputToggle = parts.Toggle;

export { createPasswordInputController } from "@ui-sdk/core/password-input";

export type {
  InputValueChangeReason,
  PasswordInputController,
  PasswordInputOptions,
  PasswordInputPrimitive,
  PasswordInputState,
  PasswordInputVisibleChangeReason,
} from "@ui-sdk/core/password-input";

export { PasswordInput, PasswordInputControl, PasswordInputToggle };
