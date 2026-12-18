// Tabs (port of `@ui-sdk/solid`'s `tabs`).
import { tabsIndicator, tabsItemIcons } from "@ui-sdk/core/renderer";
import { tabs } from "@ui-sdk/core/tabs";
import type {
  TabsIndicatorProps,
  TabsIndicatorState,
  TabsTabIconProps,
  TabsTabIconState,
} from "@ui-sdk/core/tabs";
import { atom } from "ilha";

import { createParts, omit, useHandle, usePart } from "./primitive.ts";
import type { PartProps } from "./primitive.ts";

const parts = createParts(tabs, {
  list: "div",
  panel: "div",
  root: "div",
  tab: "button",
});

let nextTabIconId = 0;

/**
 * Layered sections of content, one shown at a time.
 * `T` is inferred from `value`, `defaultValue` or `onValueChange`.
 * @stable
 */
const Tabs = parts.Root;

/**
 * The row of tabs, a tablist with one tab stop and arrow keys between its tabs.
 * @stable
 */
const TabsList = parts.List;

/**
 * A tab. Selecting it shows the panel with the same `value`.
 * @stable
 */
const TabsTab = parts.Tab;

/**
 * An icon inside a tab. A tab with only an icon needs an `aria-label`. Screen readers skip it, and
 * `mirror` flips it in right-to-left text.
 * @stable
 */
function TabsTabIcon(
  props: PartProps<"span", TabsTabIconState> & TabsTabIconProps
) {
  const owner = useHandle(tabs);
  owner.instance.use(tabsItemIcons);
  const id = atom.lazy(() => `ilha-ui-sdk-${(nextTabIconId += 1)}`, {
    snapshot: false,
  });

  return usePart(
    owner,
    "tab-icon",
    () => ({ id: id(), mirror: props.mirror }),
    omit(props, "mirror"),
    "span"
  );
}

/**
 * Marks the selected tab. Its box comes from the `--active-tab-*` variables, measured from the tab list.
 * @stable
 */
function TabsIndicator(
  props: PartProps<"span", TabsIndicatorState> & TabsIndicatorProps
) {
  const owner = useHandle(tabs);
  owner.instance.use(tabsIndicator);

  return usePart(
    owner,
    "indicator",
    () => ({ followHover: props.followHover }),
    omit(props, "followHover"),
    "span"
  );
}

/**
 * The content of the tab with the same `value`, shown while that tab is selected.
 * @stable
 */
const TabsPanel = parts.Panel;

export { createTabsController } from "@ui-sdk/core/tabs";

export type {
  TabsApi,
  TabsChangeOptions,
  TabsController,
  TabsDirection,
  TabsIndicatorProps,
  TabsIndicatorState,
  TabsListState,
  TabsOptions,
  TabsOrientation,
  TabsPanelProps,
  TabsPanelState,
  TabsPrimitive,
  TabsState,
  TabsTabIconProps,
  TabsTabIconState,
  TabsTabProps,
  TabsTabState,
  TabsValueChangeReason,
} from "@ui-sdk/core/tabs";

export { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab, TabsTabIcon };
