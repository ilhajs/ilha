import {
  selectAllKey,
  selectArrow,
  selectClear,
  selectEmpty,
  selectItemIcons,
  selectItemIndicator,
  selectItemText,
  selectSearch,
  selectSelectAll,
  selectStatus,
} from "@ui-sdk/core/renderer";
// Select (port of `@ui-sdk/solid`'s `select`).
//
// The list renders inline, in place, while its slot is present: Ilha has no
// portal, so a second island (and its broken context/atoms) is out. The
// `container` option is accepted and ignored for the same reason, and the
// sheet-positioning viewport wrapper is skipped: the content positions
// itself. Ancestor overflow or stacking contexts clip it; that is the
// documented tradeoff.
import { select as selectPrimitive } from "@ui-sdk/core/select";
import type {
  SelectArrowState,
  SelectClearProps,
  SelectClearState,
  SelectContentProps,
  SelectContentState,
  SelectEmptyState,
  SelectInputState,
  SelectItemIconProps,
  SelectItemIconState,
  SelectItemIndicatorProps,
  SelectItemIndicatorState,
  SelectItemProps,
  SelectItemState,
  SelectItemTextState,
  SelectOptions,
  SelectSelectAllState,
  SelectStatusState,
  SelectTriggerProps,
  SelectTriggerState,
  SelectValueProps,
  SelectValueState,
} from "@ui-sdk/core/select";
import { atom, context, createContext, untrack, watch } from "ilha";
import type { JSX } from "ilha/jsx-runtime";

import { useControllerTarget } from "./controller-target.ts";
import { joinField, useFieldControl } from "./field-context.ts";
import { formInputs } from "./form-inputs.tsx";
import { ListItems, markSegments, textToMark } from "./list-text.tsx";
import { useControllerEntry, usePopupContainer } from "./popup.ts";
import type { PopupContainer } from "./popup.ts";
import {
  childOf,
  createParts,
  omit,
  providePrimitive,
  renderStatic,
  sharesProps,
  useAround,
  usePart,
  usePrimitive,
} from "./primitive.ts";
import type { PartProps, PrimitiveHandle } from "./primitive.ts";

sharesProps(selectPrimitive, "item");

const parts = createParts(selectPrimitive, {
  item: "div",
  group: "div",
  "group-label": "div",
  separator: "div",
  "scroll-up-arrow": "div",
  "scroll-down-arrow": "div",
});

const SelectContext = createContext<PrimitiveHandle<
  typeof selectPrimitive
> | null>(null);

// Function values in contexts are invoked on read (an effect-atom rule), so
// every context value here is an object, like the menubar's: bare getters
// would run with effect internals and poison the flag.
const ContainerContext = createContext<{ container: () => unknown } | null>(
  null
);

// Where a SelectContent among the select's children says it's there, so a
// data select renders its own list only when there's none.
const OwnContentContext = createContext<{
  register: (present: boolean) => void;
} | null>(null);

// The placeholder a value outside the select shows, like for a preview.
const placeholders = new WeakMap<object, () => string | undefined>();

function useSelect() {
  const select = context(SelectContext)();

  if (!select) {
    throw new Error("Select parts must be used inside <Select>.");
  }

  return select;
}

// Element props that mean something else on a select part.
type Clashing = "value" | "onChange" | "onSelect";

/**
 * The props of `Select`.
 * @stable
 */
type SelectProps<
  T = string,
  Multiple extends boolean | undefined = false,
> = SelectOptions<T, Multiple> & {
  children?: JSX.Element;
};

// Registers a part as the select's content once per mount, so re-renders
// don't count it again and unmount drops only its share.
function registerContent(register: ((present: boolean) => void) | undefined) {
  const state = atom.lazy(() => ({ registered: false }), { snapshot: false })();

  if (register && !state.registered) {
    state.registered = true;
    register(true);
  }

  watch.once(() => () => {
    if (register && state.registered) {
      state.registered = false;
      register(false);
    }
  });
}

/**
 * A value picked from a list. `T` is inferred from `value`, `defaultValue`,
 * `items` or `onValueChange`, and `multiple` makes the value a list.
 * @stable
 */
function Select<T = string, Multiple extends boolean | undefined = false>(
  props: SelectProps<T, Multiple>
) {
  const field = useFieldControl();
  const options = omit(props, "children", "container");

  const select = usePrimitive(selectPrimitive, () => ({
    ...options,
    name: (props as SelectOptions<any, any>).name ?? field?.name(),
    disabled: (props as SelectOptions<any, any>).disabled || field?.disabled(),
  }));

  useControllerEntry(() => props.controller, select);
  placeholders.set(select, () => props.placeholder);
  // Without `itemToLabel`, the trigger shows labels only once the items are
  // prepared for selection: prepare them, if the selection needs it.
  watch.once(() => {
    if (!untrack(() => (props as SelectOptions<any, any>).itemToLabel)) {
      const { internal } = select.api;

      if (internal.selection.needsItems(internal.hasValueIcon())) {
        internal.prepare();
      }
    }
  });
  // Written by content parts among the children, while the children render.
  // The count carries it to the sibling own content on the server and first
  // paint too, and the atom to later mounts and unmounts.
  const contentState = atom.lazy(() => ({ count: 0, present: false }), {
    snapshot: false,
  });
  const content = contentState();
  const hasContent = atom(false, { snapshot: false });

  const setHasContent = (next: boolean) => {
    content.count += next ? 1 : -1;
    const shown = content.count > 0;

    if (content.present !== shown) {
      content.present = shown;
      queueMicrotask(() => {
        try {
          hasContent.set(shown);
        } catch {
          // The select unmounted before the tick ran: the atom is gone with it.
        }
      });
    }
  };

  const children = childOf(props);
  const items = () => (props as SelectOptions<any, any>).items;
  const multiple = () => (props as SelectOptions<any, any>).multiple;

  return (
    <SelectContext.Provider value={select}>
      <ContainerContext.Provider value={{ container: () => props.container }}>
        {providePrimitive(select, () => (
          <>
            <OwnContentContext.Provider value={{ register: setHasContent }}>
              {children as JSX.Element}
              <SelectOwnContent
                has={() => !!items() && !content.present && !hasContent()}
              />
            </OwnContentContext.Provider>
            {formInputs(select, multiple)}
          </>
        ))}
      </ContainerContext.Provider>
    </SelectContext.Provider>
  );
}

// A data select's own list, rendered after the children (whose content, if
// any, registered first), so it shows only when there's none — on the
// server and the first paint too, not just after a tick.
function SelectOwnContent(props: { has: () => boolean }) {
  return (
    <OwnContentContext.Provider value={null}>
      {props.has() ? <SelectContent /> : null}
    </OwnContentContext.Provider>
  );
}

/**
 * A visible label for the select.
 * @stable
 */
function SelectLabel(props: PartProps<"div">) {
  return usePart(useSelect(), "label", undefined, props, "div");
}

type TriggerPartProps = Omit<
  PartProps<"button", SelectTriggerState>,
  Clashing
> &
  SelectTriggerProps;

/**
 * The button that opens the list, showing the value. A trigger outside the
 * select connects through `controller`.
 * @stable
 */
function SelectTrigger(props: TriggerPartProps) {
  const select = useControllerTarget(
    () =>
      (props as { controller?: SelectOptions<any, any>["controller"] })
        .controller,
    context(SelectContext)()
  );

  const rest = omit(props, "disabled", "controller");
  const field = useFieldControl(rest);
  const current = select();

  return current ? (
    <SelectContext.Provider value={current}>
      {usePart(
        current,
        "trigger",
        () => ({
          disabled: props.disabled,
          named:
            !!field ||
            ((rest as Record<string, any>)["aria-labelledby"] !== null &&
              (rest as Record<string, any>)["aria-labelledby"] !== undefined),
        }),
        joinField(field, withValue(rest), "button"),
        "button"
      )}
    </SelectContext.Provider>
  ) : (
    renderStatic(
      "button",
      () => ({
        attrs: { type: "button", disabled: props.disabled ? "" : undefined },
        state: {
          open: false,
          disabled: !!props.disabled,
          readOnly: false,
          required: false,
          placeholder: true,
        },
      }),
      joinField(field, rest, "button")
    )
  );
}

function withValue(rest: Record<string, any>) {
  const children = childOf(rest);

  return {
    ...rest,
    get children() {
      return children ?? <SelectValue />;
    },
  };
}

const unselected = {
  value: null,
  label: "",
  labels: [],
  placeholder: true,
};

/**
 * What the trigger shows: the value's label, or the placeholder.
 * @stable
 */
function SelectValue(
  props: Omit<PartProps<"span", SelectValueState>, Clashing> & SelectValueProps
) {
  const select = context(SelectContext)();
  const rest = omit(props, "placeholder", "maxLabels", "getMoreLabel");

  if (!select) {
    return renderStatic("span", () => ({ attrs: {}, state: unselected }), {
      ...rest,
      get children() {
        return props.children ?? props.placeholder ?? null;
      },
    });
  }

  const current = select;

  const placeholder = () =>
    placeholders.get(current)?.() ?? current.state.placeholder;

  const part = () => ({
    placeholder: props.placeholder,
    maxLabels: props.maxLabels,
    getMoreLabel: props.getMoreLabel,
  });

  const children = childOf(props);

  const user = {
    ...rest,
    get children() {
      return (
        children ??
        ((state: SelectValueState) =>
          state.placeholder
            ? (props.placeholder ?? placeholder() ?? null)
            : state.label)
      );
    },
  };

  return usePart(current, "value", part, user, "span");
}

/**
 * The popup that holds the list, positioned against the trigger.
 * Renders inline, in place, while present (no portal).
 * @stable
 */
function SelectContent(
  props: PartProps<"div", SelectContentState> & SelectContentProps
) {
  const select = useSelect();
  const fromRoot = context(ContainerContext)()?.container;

  const target = usePopupContainer(
    () => (props.container ?? fromRoot?.()) as PopupContainer
  );

  void target;
  // Register while the children render, so a following own-content part
  // sees it on the server and the first paint too. Unregistered on unmount.
  registerContent(context(OwnContentContext)()?.register);

  const content = () => ({
    side: props.side,
    align: props.align,
    sideOffset: props.sideOffset,
    alignOffset: props.alignOffset,
    collisionPadding: props.collisionPadding,
    arrowPadding: props.arrowPadding,
    anchor: props.anchor,
    alignItemWithTrigger: props.alignItemWithTrigger,
    initialFocus: props.initialFocus,
    finalFocus: props.finalFocus,
    keepMounted: props.keepMounted,
  });

  const children = childOf(props);

  const rest = omit(
    props,
    "side",
    "align",
    "sideOffset",
    "alignOffset",
    "collisionPadding",
    "arrowPadding",
    "anchor",
    "alignItemWithTrigger",
    "initialFocus",
    "finalFocus",
    "keepMounted",
    "container"
  );

  const body = {
    ...rest,
    get children() {
      // From the part's state, so items that arrive after the select rendered
      // still render their rows.
      return (
        children ??
        ((state: SelectContentState) =>
          state.items ? <SelectItems items={state.items} /> : null)
      );
    },
  };

  const open = select.present("content", content);
  const element = usePart(select, "content", content, body, "div");

  return open ? element : null;
}

/**
 * The listbox. Without children, it renders the select's `items`, filtered.
 * @stable
 */
function SelectList(props: PartProps<"div", SelectContentState>) {
  const select = useSelect();
  select.instance.use(selectSearch);
  const children = childOf(props);

  const rest = {
    ...props,
    get children() {
      return (
        children ??
        ((state: SelectContentState) =>
          state.items ? <SelectItems items={state.items} /> : null)
      );
    },
  };

  return usePart(select, "list", undefined, rest, "div");
}

/**
 * The search field that filters the list.
 * @stable
 */
function SelectInput(props: PartProps<"input", SelectInputState>) {
  const select = useSelect();
  select.instance.use(selectSearch);
  return usePart(select, "input", undefined, props, "input");
}

/**
 * What shows when no item matches the search. Hidden while something does.
 * @stable
 */
function SelectEmpty(props: PartProps<"div", SelectEmptyState>) {
  const select = useSelect();
  select.instance.use(selectEmpty);
  const children = childOf(props);

  const rest = {
    ...props,
    get children() {
      return typeof children === "function"
        ? children
        : (state: SelectEmptyState) => (state.empty ? children : null);
    },
  };

  return usePart(select, "empty", undefined, rest, "div");
}

/**
 * How many items match the search, for screen readers.
 * @stable
 */
function SelectStatus(props: PartProps<"div", SelectStatusState>) {
  const select = useSelect();
  select.instance.use(selectStatus);
  return usePart(select, "status", undefined, props, "div");
}

/**
 * An option. Pressing it chooses it, or toggles it with `multiple`.
 * @stable
 */
const SelectItem = parts.Item as <T = string>(
  props: Omit<PartProps<"div", SelectItemState>, Clashing> & SelectItemProps<T>
) => JSX.Element;

/**
 * An item's text with the query's matches in `<mark>`.
 * @stable
 */
function SelectItemText(props: PartProps<"span", SelectItemTextState>) {
  const select = useSelect();
  select.instance.use(selectItemText);
  const item = useAround(selectPrimitive, "item");

  if (!item) {
    throw new Error("<SelectItemText> must be used inside <SelectItem>.");
  }

  const key = () => (item() as { value: string }).value;

  const part = () => ({
    id: key(),
    text: textToMark(
      props.children,
      (item() as { label?: string }).label ?? key()
    ),
  });

  const children = childOf(props);

  const rest = {
    ...props,
    get children() {
      return typeof children === "function"
        ? children
        : (state: { segments: { text: string; match: boolean }[] }) =>
            markSegments(state.segments);
    },
  };

  return usePart(select, "item-text", part, rest, "span");
}

/**
 * A checkbox that chooses every item. Sits in a group, choosing its items.
 * @stable
 */
function SelectSelectAll(props: PartProps<"div", SelectSelectAllState>) {
  const select = useSelect();
  select.instance.use(selectSelectAll);
  const group = useAround(selectPrimitive, "group")?.().id as
    | string
    | undefined;

  return usePart(
    select,
    "select-all",
    () => ({ id: selectAllKey(group) }),
    props,
    "div"
  );
}

/**
 * The check beside a chosen item.
 * @stable
 */
function SelectItemIndicator(
  props: PartProps<"span", SelectItemIndicatorState> & SelectItemIndicatorProps
) {
  const select = useSelect();
  select.instance.use(selectItemIndicator);
  const item = useAround(selectPrimitive, "item");

  if (!item) {
    throw new Error("<SelectItemIndicator> must be used inside <SelectItem>.");
  }

  const idBox = atom.lazy(() => `ilha-ui-sdk-${(nextSelectId += 1)}`, {
    snapshot: false,
  });

  const id = idBox();
  const itemValue = () => item().value as string | undefined;

  return usePart(
    select,
    "item-indicator",
    () => ({
      id,
      item: itemValue(),
      keepMounted: props.keepMounted,
    }),
    omit(props, "keepMounted"),
    "span"
  );
}

/**
 * An item's icon, or the value's icon in the trigger. Needs the items.
 * @stable
 */
function SelectItemIcon(
  props: PartProps<"span", SelectItemIconState> & SelectItemIconProps
) {
  const select = useSelect();
  select.instance.use(selectItemIcons);
  const item = useAround(selectPrimitive, "item");

  const idBox = atom.lazy(() => `ilha-ui-sdk-${(nextSelectId += 1)}`, {
    snapshot: false,
  });

  const part = () => ({
    id: idBox(),
    mirror: props.mirror,
    item: (item?.() as { value: string } | undefined)?.value,
  });

  return usePart(select, "item-icon", part, omit(props, "mirror"), "span");
}

/**
 * The chosen value's icon, shown in the trigger next to the value.
 * @stable
 */
function SelectValueIcon(props: Omit<PartProps<"span">, "children">) {
  const select = context(SelectContext)();

  if (!select) {
    return null;
  }

  select.instance.use(selectItemIcons);

  return usePart(select, "value-icon", undefined, props, "span");
}

/**
 * Items under one heading.
 * @stable
 */
const SelectGroup = parts.Group;

/**
 * A group's heading.
 * @stable
 */
const SelectGroupLabel = parts.GroupLabel;

/**
 * A line between groups.
 * @stable
 */
const SelectSeparator = parts.Separator;

/**
 * A button that empties the value.
 * @stable
 */
function SelectClear(
  props: PartProps<"button", SelectClearState> & SelectClearProps
) {
  const select = useSelect();
  select.instance.use(selectClear);
  return usePart(
    select,
    "clear",
    () => ({ keepMounted: props.keepMounted }),
    omit(props, "keepMounted"),
    "button"
  );
}

/**
 * An arrow on the list's edge that points at its trigger.
 * @stable
 */
function SelectArrow(props: PartProps<"div", SelectArrowState>) {
  const select = useSelect();
  select.instance.use(selectArrow);
  return usePart(select, "arrow", undefined, props, "div");
}

/**
 * Scrolls the list up while the pointer rests on it. Hidden while the list is at its top.
 * @stable
 */
const SelectScrollUpArrow = parts.ScrollUpArrow;

/**
 * Scrolls the list down while the pointer rests on it. Hidden while the list is at its bottom.
 * @stable
 */
const SelectScrollDownArrow = parts.ScrollDownArrow;

/**
 * The select's items rendered with its parts: an option per item, groups
 * with their labels, and separators.
 * @stable
 */
function SelectItems(props: { items: readonly unknown[] }) {
  return (
    <ListItems
      items={props.items as Parameters<typeof ListItems>[0]["items"]}
      parts={listParts}
    />
  );
}

const listParts = {
  Item: SelectItem,
  Group: SelectGroup,
  GroupLabel: SelectGroupLabel,
  Separator: SelectSeparator,
};

let nextSelectId = 0;

export { createSelectController } from "@ui-sdk/core/select";

export type {
  ListAnnouncement,
  ListData,
  ListFilter,
  ListGroup,
  ListHighlightDetails,
  ListItem,
  ListSeparator,
  MatchSegment,
  SelectApi,
  SelectArrowState,
  SelectChangeOptions,
  SelectClearProps,
  SelectClearState,
  SelectContentProps,
  SelectContentState,
  SelectController,
  SelectDismissReason,
  SelectEmptyState,
  SelectFinalFocus,
  SelectInitialFocus,
  SelectInputState,
  SelectItemIconProps,
  SelectItemIconState,
  SelectItemIndicatorProps,
  SelectItemIndicatorState,
  SelectItemProps,
  SelectItemState,
  SelectItemTextState,
  SelectOpenChangeReason,
  SelectOptions,
  SelectPrimitive,
  SelectQueryChangeReason,
  SelectSelectAllState,
  SelectSharedOptions,
  SelectStatusState,
  SelectTriggerProps,
  SelectTriggerState,
  SelectValue as SelectValueData,
  SelectValueChangeReason,
  SelectValueProps,
  SelectValueState,
} from "@ui-sdk/core/select";

export {
  Select,
  SelectArrow,
  SelectClear,
  SelectContent,
  SelectEmpty,
  SelectGroup,
  SelectGroupLabel,
  SelectInput,
  SelectItem,
  SelectItemIcon,
  SelectItemIndicator,
  SelectItems,
  SelectItemText,
  SelectLabel,
  SelectList,
  type SelectProps,
  SelectScrollDownArrow,
  SelectScrollUpArrow,
  SelectSelectAll,
  SelectSeparator,
  SelectStatus,
  SelectTrigger,
  SelectValue,
  SelectValueIcon,
};
