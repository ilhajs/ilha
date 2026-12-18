// Popup helpers (port of `@ui-sdk/solid`'s `popup`).
//
// Ilha has no portal, so popups render inline, in place, while their slot is
// present: a second island (and its broken context/atoms) is out. Ancestor
// overflow or stacking contexts clip them; that is the documented tradeoff.
// The `container` option is accepted and ignored everywhere for the same
// reason, and the sheet-positioning viewport wrapper is skipped: the content
// positions itself.
import type { Primitive, PropsOf, SlotName } from "@ui-sdk/core";
import type { JSX } from "ilha/jsx-runtime";

import { usePart } from "./primitive.ts";
import type { PrimitiveHandle } from "./primitive.ts";

// Where a popup renders: an element or fragment, or nothing to render in place.
type PopupContainer = Element | DocumentFragment | null | undefined;

// Kept because a caller may compare against it; with no portals no popup has
// a container of its own.
const noContainer: () => PopupContainer = () => null;

// The popup's container: with no portals every popup renders in place, so
// this is only the caller's own, for API parity with the Solid adapter.
function usePopupContainer(own: () => PopupContainer) {
  return own;
}

// A popup content's container: its own, else the one its root provides.
function resolvePopupContainer(
  props: { container?: PopupContainer },
  fromRoot: () => PopupContainer = noContainer
) {
  return usePopupContainer(() => props.container ?? fromRoot());
}

// A root's container. Under a root of its kind that names one, a root without
// one still gives its own, so its content does not pick that one up. The
// result is an object because Ilha invokes a function provided as a context
// value.
function rootContainer(
  props: { container?: PopupContainer },
  outer: () => PopupContainer = noContainer
): { container: () => PopupContainer } {
  return {
    container:
      "container" in props || outer !== noContainer
        ? () => props.container
        : outer,
  };
}

// Renders a popup in place, ignoring its container (no portal).
function renderPopup(
  element: () => JSX.Element,
  _container: () => PopupContainer
) {
  return element();
}

/**
 * A popup's part, like its content or backdrop, rendered in place while its
 * slot is present. Presence is checked before the popup renders, so a closed
 * popup mounts nothing. The sheet `viewport` wrapper is skipped (see the
 * module header).
 */
function popupPart<P extends Primitive, S extends SlotName<P>>(
  popup: PrimitiveHandle<P>,
  slot: S,
  part: () => PropsOf<P, S>,
  props: Record<string, any>,
  _container?: () => PopupContainer,
  _viewport?: (
    popup: PrimitiveHandle<P>,
    element: () => JSX.Element
  ) => JSX.Element
) {
  const open = popup.present(slot, part);
  const element = usePart(popup, slot, part, props, "div");

  return open ? element : null;
}

/**
 * Wraps a popup's content in the full-screen viewport a sheet sits in. With
 * no portals the content positions itself, so this is the element unchanged.
 */
function sheetViewport<P extends Primitive>(
  _popup: PrimitiveHandle<P>,
  element: () => JSX.Element
) {
  return element();
}

export {
  useControllerEntry,
  useControllerTarget,
  withTarget,
} from "./controller-target.ts";

export {
  noContainer,
  type PopupContainer,
  popupPart,
  renderPopup,
  resolvePopupContainer,
  rootContainer,
  sheetViewport,
  usePopupContainer,
};
