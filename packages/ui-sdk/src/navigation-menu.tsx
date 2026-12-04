// Navigation menu (port of `@ui-sdk/solid`'s `navigation-menu`).
//
// When a `<NavigationMenuViewport>` is mounted, `<NavigationMenuContent>`
// renders its panel inside the viewport so the viewport's frame, sizing
// (`--viewport-width` / `--viewport-height`), and top-layer popover positioning
// wrap the active content. Without a viewport, content renders inline in place.
import { navigationMenu as navigationMenuPrimitive } from "@ui-sdk/core/navigation-menu";
import type {
  NavigationMenuContentProps,
  NavigationMenuContentState,
  NavigationMenuItemProps,
  NavigationMenuItemState,
  NavigationMenuLinkIconProps,
  NavigationMenuLinkIconState,
  NavigationMenuOptions,
  NavigationMenuState,
  NavigationMenuViewportProps,
  NavigationMenuViewportState,
} from "@ui-sdk/core/navigation-menu";
import { atom, context, createContext, watch } from "ilha";
import type { JSX } from "ilha/jsx-runtime";
import { getFiber } from "ilha/renderer";

import type { PopupContainer } from "./popup.ts";
import {
  createParts,
  omit,
  renderAs,
  useHandle,
  useNearest,
  usePart,
} from "./primitive.ts";
import type { PartProps } from "./primitive.ts";

const parts = createParts(navigationMenuPrimitive, {
  root: "nav",
  list: "ul",
  trigger: "button",
  link: "a",
  indicator: "div",
});

// The item a part is in, by value. Wrapped in an object: Ilha atoms treat a
// provided function as an updater, so a bare getter would be called on
// provide.
const ItemContext = createContext<{ value: () => string } | null>(null);

// Registry shared between `<NavigationMenuContent>` and `<NavigationMenuViewport>`
// within the same `<NavigationMenu>`. When a viewport is mounted, each content
// registers its props here and the viewport renders the active content(s) as
// its own children, preserving Ilha fibers, context, and top-layer styling.
interface ContentEntry {
  value: string;
  props: Omit<PartProps<"div", NavigationMenuContentState>, Clashing> &
    NavigationMenuContentProps & { container?: PopupContainer };
}

interface ViewportRegistry {
  hasViewport: () => boolean;
  setHasViewport: (present: boolean) => void;
  tick: () => number;
  entries: Map<string, ContentEntry>;
  upsert: (key: string, entry: ContentEntry) => void;
  remove: (key: string) => void;
}

const ViewportContext = createContext<ViewportRegistry | null>(null);

function createViewportRegistry(): ViewportRegistry {
  const fiber = getFiber();
  const hasViewport = atom(false, { snapshot: false });
  const tick = atom(0, { snapshot: false });
  const entries = new Map<string, ContentEntry>();
  let scheduled = false;

  const bump = () => {
    if (scheduled || fiber?.closed) {
      return;
    }

    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;

      if (fiber?.closed) {
        return;
      }

      tick.set(tick() + 1);
    });
  };

  return {
    hasViewport: () => hasViewport(),
    setHasViewport: (present: boolean) => {
      if (!fiber?.closed && hasViewport() !== present) {
        hasViewport.set(present);
      }
    },
    tick: () => tick(),
    entries,
    upsert(key, entry) {
      entries.set(key, entry);

      if (!fiber?.closed && hasViewport()) {
        bump();
      }
    },
    remove(key) {
      if (entries.delete(key) && !fiber?.closed && hasViewport()) {
        bump();
      }
    },
  };
}

function useItem(part: string) {
  const item = context(ItemContext)();

  if (item === null) {
    throw new Error(
      `<NavigationMenu${part}> must be used inside <NavigationMenuItem>.`
    );
  }

  return item.value;
}

// Element props that mean something else on a navigation menu.
type Clashing = "value" | "defaultValue" | "onChange" | "onSelect";

/**
 * The props of `NavigationMenu`.
 * @stable
 */
type NavigationMenuProps<T extends string = string> = NavigationMenuOptions<T> &
  Omit<PartProps<"nav", NavigationMenuState<T>>, Clashing>;

let nextNavigationMenuId = 0;

/**
 * A <nav> landmark. Inside another menu's content it's a nested menu, which
 * renders a <div> and closes with its parent.
 * @stable
 */
function NavigationMenu<T extends string = string>(
  props: NavigationMenuProps<T>
) {
  const parentMenu = useNearest(navigationMenuPrimitive);
  const parentItem = context(ItemContext)();
  const nested = !!parentMenu && parentItem !== null;

  const registryBox = atom.lazy(() => createViewportRegistry(), {
    snapshot: false,
  });

  // Accepted and ignored: with no portal every content renders in place.
  const rest = omit(props, "container");

  return (
    <ItemContext.Provider value={null}>
      <ViewportContext.Provider value={registryBox()}>
        <parts.Root<T>
          {...(rest as NavigationMenuProps<T>)}
          render={props.render ?? renderAs(() => (nested ? "div" : "nav"))}
          parent={
            parentMenu && parentItem
              ? { api: parentMenu.api, item: parentItem.value() }
              : undefined
          }
        />
      </ViewportContext.Provider>
    </ItemContext.Provider>
  );
}

/**
 * The list of top-level items.
 * @stable
 */
const NavigationMenuList = parts.List;

/**
 * One item: a link, or a trigger and the content it opens.
 * @stable
 */
function NavigationMenuItem(
  props: Omit<PartProps<"li", NavigationMenuItemState>, Clashing> &
    NavigationMenuItemProps
) {
  const menu = useHandle(navigationMenuPrimitive);

  const idBox = atom.lazy(() => `ilha-ui-sdk-${(nextNavigationMenuId += 1)}`, {
    snapshot: false,
  });

  const generated = idBox();
  const value = () => props.value ?? generated;

  return (
    <ItemContext.Provider value={{ value }}>
      {usePart(
        menu,
        "item",
        () => ({ value: value() }),
        omit(props, "value"),
        "li"
      )}
    </ItemContext.Provider>
  );
}

/**
 * The button that opens its item's content. Resting the pointer on it opens the content too.
 * @stable
 */
const NavigationMenuTrigger = parts.Trigger;

function ContentPart(props: {
  value: string;
  contentProps: Omit<PartProps<"div", NavigationMenuContentState>, Clashing> &
    NavigationMenuContentProps & { container?: PopupContainer };
}) {
  const menu = useHandle(navigationMenuPrimitive);
  const p = props.contentProps;

  const content = () => ({
    value: props.value,
    side: p.side,
    align: p.align,
    sideOffset: p.sideOffset,
    alignOffset: p.alignOffset,
    collisionPadding: p.collisionPadding,
    arrowPadding: p.arrowPadding,
    anchor: p.anchor,
    keepMounted: p.keepMounted,
    hiddenUntilFound: p.hiddenUntilFound,
  });

  const rest = omit(
    p,
    "side",
    "align",
    "sideOffset",
    "alignOffset",
    "collisionPadding",
    "arrowPadding",
    "anchor",
    "keepMounted",
    "hiddenUntilFound",
    "container"
  );

  const open = menu.present("content", content);
  const element = usePart(menu, "content", content, rest, "div");

  return open ? element : null;
}

/**
 * Renders inside `<NavigationMenuViewport>` when one is mounted, or inline in
 * place while its item is open.
 * @stable
 */
function NavigationMenuContent(
  props: Omit<PartProps<"div", NavigationMenuContentState>, Clashing> &
    NavigationMenuContentProps & { container?: PopupContainer }
) {
  const value = useItem("Content");
  const registry = context(ViewportContext)();
  const key = value();

  if (registry) {
    registry.upsert(key, { value: key, props });
    watch.once(() => () => {
      registry.remove(key);
    });

    if (registry.hasViewport()) {
      return null;
    }
  }

  return <ContentPart value={key} contentProps={props} />;
}

/**
 * A link. Pressing it closes the menu, and `current` marks the current page with `aria-current="page"`.
 * @stable
 */
const NavigationMenuLink = parts.Link;

/**
 * An icon inside a link. Screen readers skip it, and `mirror` flips it in right-to-left text.
 * @stable
 */
function NavigationMenuLinkIcon(
  props: PartProps<"span", NavigationMenuLinkIconState> &
    NavigationMenuLinkIconProps
) {
  const menu = useHandle(navigationMenuPrimitive);

  const idBox = atom.lazy(() => `ilha-ui-sdk-${(nextNavigationMenuId += 1)}`, {
    snapshot: false,
  });

  const id = idBox();

  // Keyed by its own id, so several icons stay apart.
  return usePart(
    menu,
    "link-icon",
    () => ({ id, mirror: props.mirror }),
    omit(props, "mirror"),
    "span"
  );
}

/**
 * The one panel every content renders into. It takes the open content's size
 * as --viewport-width and --viewport-height, and moves to the open trigger.
 * @stable
 */
function NavigationMenuViewport(
  props: PartProps<"div", NavigationMenuViewportState> &
    NavigationMenuViewportProps & { container?: PopupContainer }
) {
  const menu = useHandle(navigationMenuPrimitive);
  const registry = context(ViewportContext)();

  if (registry) {
    registry.setHasViewport(true);
    watch.once(() => () => {
      registry.setHasViewport(false);
    });
    registry.tick();
  }

  const viewport = () => ({
    side: props.side,
    align: props.align,
    sideOffset: props.sideOffset,
    alignOffset: props.alignOffset,
    collisionPadding: props.collisionPadding,
    arrowPadding: props.arrowPadding,
    anchor: props.anchor,
  });

  const hostedChildren = registry
    ? (state: NavigationMenuViewportState) => (
        <>
          {[...registry.entries.values()].map((entry) => (
            <ItemContext.Provider
              key={entry.value}
              value={{ value: () => entry.value }}
            >
              <ContentPart value={entry.value} contentProps={entry.props} />
            </ItemContext.Provider>
          ))}
          {typeof props.children === "function"
            ? props.children(state)
            : (props.children as JSX.Element)}
        </>
      )
    : props.children;

  const rest = {
    ...omit(
      props,
      "side",
      "align",
      "sideOffset",
      "alignOffset",
      "collisionPadding",
      "arrowPadding",
      "anchor",
      "container",
      "children"
    ),
    children: hostedChildren,
  };

  const open = menu.present("viewport", viewport);
  const element = usePart(menu, "viewport", viewport, rest, "div");

  return open ? element : null;
}

/**
 * Sits under the open trigger, or under the link with `current` while every panel is closed. Screen readers
 * skip it.
 * @stable
 */
const NavigationMenuIndicator = parts.Indicator;

export { createNavigationMenuController } from "@ui-sdk/core/navigation-menu";

export type {
  NavigationMenuApi,
  NavigationMenuChangeOptions,
  NavigationMenuContentProps,
  NavigationMenuContentState,
  NavigationMenuController,
  NavigationMenuIndicatorProps,
  NavigationMenuIndicatorState,
  NavigationMenuItemProps,
  NavigationMenuItemState,
  NavigationMenuLinkIconProps,
  NavigationMenuLinkIconState,
  NavigationMenuLinkProps,
  NavigationMenuLinkState,
  NavigationMenuListState,
  NavigationMenuMotion,
  NavigationMenuOptions,
  NavigationMenuOrientation,
  NavigationMenuPrimitive,
  NavigationMenuState,
  NavigationMenuTriggerProps,
  NavigationMenuTriggerState,
  NavigationMenuValueChangeReason,
  NavigationMenuViewportProps,
  NavigationMenuViewportState,
} from "@ui-sdk/core/navigation-menu";

export {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuIndicator,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuLinkIcon,
  NavigationMenuList,
  type NavigationMenuProps,
  NavigationMenuTrigger,
  NavigationMenuViewport,
};
