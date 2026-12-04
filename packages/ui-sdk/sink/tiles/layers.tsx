import {
  bindPanel,
  bindPersistentLayer,
  createColorScheme,
  createLocalStorage,
  createPopup,
  createPreference,
  definePrimitive,
  hiddenAttrs,
  isDismissal,
  openAttrs,
  popupArrow,
  popupClose,
  popupContent,
  popupDescription,
  popupState,
  popupTitle,
  popupTrigger,
  supportsTopLayer,
  type ChangeDetails,
} from "@ui-sdk/core";
import { popoverPreset } from "@ui-sdk/core/popover";
import { atom, watch } from "ilha";

import { createConfirm } from "../../src/alert-dialog.tsx";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "../../src/dialog.tsx";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "../../src/menu.tsx";
import { createOverlays, OverlayHost } from "../../src/overlays.tsx";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "../../src/popover.tsx";
import { Preferences, usePreference } from "../../src/preferences.tsx";
import { createParts } from "../../src/primitive.ts";
import {
  createResizableController,
  Resizable,
  ResizableHandle,
  ResizablePanel,
  resizableStorageKey,
} from "../../src/resizable.tsx";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "../../src/segmented-control.tsx";
import { registerShortcut, useShortcutHint } from "../../src/shortcuts.ts";
// Ported from vercel-labs/ui apps/docs/app/sink/tiles/layers.tsx (Apache-2.0). React -> Ilha; behavior and styling unchanged.
import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  CaretDownIcon,
  ChartBarIcon,
  CheckIcon,
  DesktopIcon,
  EnvelopeSimpleIcon,
  FilePdfIcon,
  HouseIcon,
  LinkIcon,
  MoonIcon,
  PaperPlaneTiltIcon,
  PauseIcon,
  PencilSimpleIcon,
  PlayIcon,
  ShareNetworkIcon,
  StarIcon,
  SunIcon,
  TrashIcon,
  TrayIcon,
  UsersIcon,
} from "../icons";
import type { Tile } from "../types";

const colorScheme = createColorScheme({
  storage: createLocalStorage("sink-layers-scheme"),
});

const accents = ["iris", "moss", "ember"] as const;

const accentLabels = { iris: "Iris", moss: "Moss", ember: "Ember" };

const accent = createPreference({
  values: accents,
  defaultValue: "iris",
  attribute: "data-accent",
  storage: createLocalStorage("sink-layers-accent"),
});

const schemeOptions = [
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "system", label: "System", icon: DesktopIcon },
] as const;

const revenueBars = [38, 52, 44, 61, 57, 72, 66, 84];

const appStats = [
  { label: "Orders", value: "1,284" },
  { label: "Refunds", value: "12" },
  { label: "Avg. order", value: "$37.50" },
];

function Theme() {
  const scheme = usePreference(colorScheme);
  const accentState = usePreference(accent);
  return (
    <div class="ly-theme">
      <div class="ly-theme-bar">
        <SegmentedControl
          class="ly-seg"
          aria-label="Theme"
          value={scheme().value}
          onValueChange={(value) => value && colorScheme.set(value)}
        >
          <SegmentedControlIndicator class="ly-seg-indicator" />
          {schemeOptions.map(({ value, label, icon: Icon }) => (
            <SegmentedControlItem key={value} value={value} class="ly-seg-item">
              <Icon size={14} weight="bold" aria-hidden />
              {label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        <div class="ly-swatches" role="group" aria-label="Accent">
          {accents.map((name) => (
            <button
              key={name}
              type="button"
              class="ly-swatch"
              data-accent={name}
              aria-label={accentLabels[name]}
              aria-pressed={accentState().value === name}
              onclick={() => accent.set(name)}
            >
              <CheckIcon size={11} weight="bold" aria-hidden />
            </button>
          ))}
        </div>
      </div>
      <p class="ly-theme-status" aria-live="polite">
        {scheme().value !== "system"
          ? "Saved in this browser"
          : scheme().system === "unknown"
            ? "Follows your system"
            : `Your system is ${scheme().system} right now`}
      </p>
      <Preferences preferences={[colorScheme, accent]}>
        <div class="ly-app" aria-label="Preview" role="img">
          <div class="ly-app-side" aria-hidden>
            <span class="ly-app-logo" />
            <span class="ly-app-nav" data-current>
              <HouseIcon size={13} weight="fill" />
              Home
            </span>
            <span class="ly-app-nav">
              <ChartBarIcon size={13} weight="bold" />
              Reports
            </span>
            <span class="ly-app-nav">
              <UsersIcon size={13} weight="bold" />
              Customers
            </span>
            <span class="ly-app-me">
              <span class="ly-app-avatar">JB</span>
              Jo Berg
            </span>
          </div>
          <div class="ly-app-main" aria-hidden>
            <span class="ly-app-head">
              <span>
                <span class="ly-app-kicker">This quarter</span>
                <span class="ly-app-figure">$48,210</span>
              </span>
              <span class="ly-app-delta">+12.4%</span>
            </span>
            <span class="ly-app-stats">
              {appStats.map((stat) => (
                <span key={stat.label} class="ly-app-stat">
                  <span class="ly-app-kicker">{stat.label}</span>
                  <span class="ly-app-stat-value">{stat.value}</span>
                </span>
              ))}
            </span>
            <span class="ly-app-chart">
              {revenueBars.map((height, index) => (
                <span
                  key={index}
                  class="ly-app-bar"
                  style={{ height: `${height}%` }}
                />
              ))}
            </span>
            <span class="ly-app-rows">
              <span class="ly-app-row">
                <span class="ly-app-avatar">MO</span>
                Mira Okafor
                <span class="ly-app-amount">$1,240</span>
              </span>
              <span class="ly-app-row">
                <span class="ly-app-avatar">TL</span>
                Tomás Lindqvist
                <span class="ly-app-amount">$860</span>
              </span>
              <span class="ly-app-row">
                <span class="ly-app-avatar">AS</span>
                Aiko Sato
                <span class="ly-app-amount">$615</span>
              </span>
            </span>
          </div>
        </div>
      </Preferences>
    </div>
  );
}

const splitId = "sink-layers-mail";
const splitDefault = [38, 62];

const readSavedWidth = () => {
  try {
    const saved = JSON.parse(
      localStorage.getItem(resizableStorageKey(splitId)) ?? "{}"
    ) as Record<string, number[]>;
    return Object.values(saved)[0]?.[0];
  } catch {
    return undefined;
  }
};

const folders = [
  { label: "Inbox", icon: TrayIcon, count: 12 },
  { label: "Starred", icon: StarIcon, count: 3 },
  { label: "Sent", icon: PaperPlaneTiltIcon, count: 0 },
];

function Split() {
  const controllerBox = atom.lazy(() => createResizableController(), {
    snapshot: false,
  });
  const controller = controllerBox();
  const savedWidth = atom<number | undefined>(undefined);
  watch.once(() => {
    savedWidth.set(readSavedWidth());
  });

  function reset() {
    controller.setLayout(splitDefault);
    localStorage.removeItem(resizableStorageKey(splitId));
    savedWidth.set(undefined);
  }

  return (
    <div class="ly-split">
      <Resizable
        class="ly-split-group"
        autoSaveId={splitId}
        controller={controller}
        onLayoutCommit={() => savedWidth.set(readSavedWidth())}
      >
        <ResizablePanel
          id="ly-folders"
          defaultSize={splitDefault[0]}
          minSize={24}
          maxSize={64}
          class="ly-split-pane ly-split-folders"
        >
          {folders.map(({ label, icon: Icon, count }, index) => (
            <span
              key={label}
              class="ly-folder"
              data-current={index === 0 || undefined}
            >
              <Icon size={14} weight="bold" aria-hidden />
              <span class="ly-folder-label">{label}</span>
              {count > 0 && <span class="ly-folder-count">{count}</span>}
            </span>
          ))}
        </ResizablePanel>
        <ResizableHandle aria-label="Resize folders" class="ly-split-handle">
          <span class="ly-split-grip" />
        </ResizableHandle>
        <ResizablePanel id="ly-message" class="ly-split-pane">
          <span class="ly-mail-from">
            <EnvelopeSimpleIcon size={14} weight="fill" aria-hidden />
            Ines Moreau
          </span>
          <span class="ly-mail-subject">Friday review moved</span>
          <span class="ly-mail-line" />
          <span class="ly-mail-line" />
          <span class="ly-mail-line" data-short />
        </ResizablePanel>
      </Resizable>
      <div class="ly-split-foot">
        <span class="ly-split-saved" aria-live="polite">
          {savedWidth() === undefined
            ? "Default layout"
            : `Saved at ${Math.round(savedWidth() ?? 0)}%`}
        </span>
        <button
          type="button"
          class="b-btn ly-split-reset"
          disabled={savedWidth() === undefined}
          onclick={reset}
        >
          <ArrowCounterClockwiseIcon size={13} weight="bold" aria-hidden />
          Reset
        </button>
      </div>
    </div>
  );
}

const episodeLength = 47 * 60 + 12;

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

function Player() {
  const playing = atom(false);
  const elapsed = atom(12 * 60 + 34);
  const lifted = atom<DOMRect | null>(null, { snapshot: false });
  const liftedOpen = atom(false, { snapshot: false });
  let player: HTMLDivElement | null = null;

  watch.once(() => {
    if (player) {
      return bindPersistentLayer(player);
    }
  });

  watch(playing, (isPlaying) => {
    if (!isPlaying) {
      return;
    }
    const timer = setInterval(
      () => elapsed.update((seconds) => Math.min(seconds + 1, episodeLength)),
      1000
    );
    return () => clearInterval(timer);
  });

  watch(liftedOpen, (open) => {
    if (open) {
      player?.showPopover();
    }
    return undefined;
  });

  const skip = (seconds: number) =>
    elapsed.update((current) =>
      Math.min(Math.max(current + seconds, 0), episodeLength)
    );

  const liftStyle = () => {
    const rect = lifted();
    return rect
      ? { top: rect.top, left: rect.left, width: rect.width }
      : undefined;
  };

  return (
    <div class="ly-listen">
      <div class="ly-player-slot">
        <div
          ref={(el) => {
            player = el;
          }}
          class="ly-player"
          data-playing={playing() || undefined}
          popover={lifted() ? "manual" : undefined}
          style={liftStyle()}
        >
          <span class="ly-cover" aria-hidden>
            <span class="ly-eq">
              <span />
              <span />
              <span />
            </span>
          </span>
          <span class="ly-track">
            <span class="ly-track-title">Shipping on Fridays</span>
            <span class="ly-track-show">Changelog Radio · Ep. 112</span>
          </span>
          <span class="ly-transport">
            <button
              type="button"
              class="ly-icon-btn"
              aria-label="Back 15 seconds"
              onclick={() => skip(-15)}
            >
              <ArrowCounterClockwiseIcon size={16} weight="bold" />
            </button>
            <button
              type="button"
              class="ly-icon-btn ly-play"
              aria-label={playing() ? "Pause" : "Play"}
              onclick={() => playing.set(!playing())}
            >
              {playing() ? (
                <PauseIcon size={16} weight="fill" />
              ) : (
                <PlayIcon size={16} weight="fill" />
              )}
            </button>
            <button
              type="button"
              class="ly-icon-btn"
              aria-label="Forward 30 seconds"
              onclick={() => skip(30)}
            >
              <ArrowClockwiseIcon size={16} weight="bold" />
            </button>
          </span>
          <span class="ly-progress">
            <span class="ly-time">{clock(elapsed())}</span>
            <span
              class="ly-progress-track"
              role="progressbar"
              aria-label="Played"
              aria-valuemin={0}
              aria-valuemax={episodeLength}
              aria-valuenow={elapsed()}
              aria-valuetext={clock(elapsed())}
            >
              <span
                class="ly-progress-fill"
                style={{ width: `${(elapsed() / episodeLength) * 100}%` }}
              />
            </span>
            <span class="ly-time">-{clock(episodeLength - elapsed())}</span>
          </span>
        </div>
      </div>
      <Dialog
        onOpenChange={(open) => {
          if (open && supportsTopLayer() && player) {
            lifted.set(player.getBoundingClientRect());
            liftedOpen.set(true);
          }
        }}
        onOpenChangeComplete={(open) => {
          if (!open && lifted()) {
            player?.hidePopover();
            lifted.set(null);
            liftedOpen.set(false);
          }
        }}
      >
        <DialogTrigger class="b-btn ly-share">
          <ShareNetworkIcon size={15} weight="bold" aria-hidden />
          Share episode
        </DialogTrigger>
        <DialogBackdrop class="ly-backdrop" />
        <DialogContent class="ly-dialog">
          <DialogTitle class="ly-dialog-title">Share episode</DialogTitle>
          <DialogDescription class="ly-dialog-desc">
            The player keeps going. Pause or skip it while you’re here.
          </DialogDescription>
          <div class="ly-link">
            <LinkIcon size={14} weight="bold" aria-hidden />
            <input
              class="ly-link-input"
              aria-label="Episode link"
              readOnly
              value={`changelog.fm/112?t=${elapsed()}`}
            />
          </div>
          <div class="ly-actions">
            <DialogClose class="b-btn" data-variant="primary">
              Done
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const notePopup = definePrimitive({
  name: "ly-note",
  options: { defaultOpen: "boolean", onOpenChange: "callback" },
  state: (options: {
    defaultOpen?: boolean;
    onOpenChange?: (open: boolean, details: ChangeDetails<string>) => void;
  }) => popupState(options),
  api: (context) => createPopup(context, { preset: popoverPreset }),
  slots: (slot) => ({
    trigger: popupTrigger(slot),
    content: popupContent(slot),
    title: popupTitle(slot),
    description: popupDescription(slot),
    close: popupClose(slot),
    arrow: popupArrow(slot),
  }),
});

const NotePopup = createParts(notePopup, {
  trigger: "button",
  content: "div",
  title: "h3",
  description: "p",
  close: "button",
  arrow: "div",
});

function Note() {
  const note = atom("Rotate after the 14:00 deploy.");
  const draft = atom(note());
  const asking = atom(false);
  let field: HTMLTextAreaElement | null = null;

  return (
    <div class="ly-task">
      <div class="ly-task-head">
        <span class="ly-task-check" aria-hidden />
        <span class="ly-task-text">
          <span class="ly-task-title">Rotate the staging keys</span>
          <span class="ly-task-meta">Due today · Infra</span>
        </span>
      </div>
      <NotePopup.Root
        onOpenChange={(open, details) => {
          if (open) {
            draft.set(note());
            asking.set(false);
            return;
          }
          if (isDismissal(details.reason) && draft() !== note()) {
            details.cancel();
            if (
              details.reason === "escape-key" ||
              details.reason === "outside-press"
            ) {
              asking.set(true);
            }
          }
        }}
      >
        <NotePopup.Trigger class="ly-note-trigger">
          <PencilSimpleIcon size={13} weight="bold" aria-hidden />
          <span class="ly-note-text">{note() || "Add a note"}</span>
        </NotePopup.Trigger>
        <NotePopup.Content
          class="b-pop ly-note-pop"
          sideOffset={10}
          collisionPadding={12}
        >
          <NotePopup.Arrow class="ly-arrow" />
          <NotePopup.Title class="ly-note-title">Edit note</NotePopup.Title>
          <NotePopup.Description class="ly-note-desc">
            Only your team sees it.
          </NotePopup.Description>
          <textarea
            ref={(el) => {
              field = el;
            }}
            class="b-input ly-note-field"
            aria-label="Note"
            rows={3}
            value={draft()}
            onchange={(event) => {
              draft.set(event.currentTarget.value);
              asking.set(false);
            }}
          />
          {asking() ? (
            <div class="ly-discard" role="alert">
              <span>Discard changes?</span>
              <span class="ly-discard-actions">
                <button
                  type="button"
                  class="b-btn"
                  onclick={() => {
                    asking.set(false);
                    field?.focus();
                  }}
                >
                  Keep editing
                </button>
                <NotePopup.Close class="b-btn ly-destroy">
                  Discard
                </NotePopup.Close>
              </span>
            </div>
          ) : (
            <div class="ly-note-actions">
              <NotePopup.Close class="b-btn">Cancel</NotePopup.Close>
              <NotePopup.Close
                class="b-btn"
                data-variant="primary"
                onclick={() => note.set(draft().trim())}
              >
                Save
              </NotePopup.Close>
            </div>
          )}
        </NotePopup.Content>
      </NotePopup.Root>
    </div>
  );
}

const receipt = definePrimitive({
  name: "ly-receipt",
  options: { defaultOpen: "boolean" },
  state: (options: { defaultOpen?: boolean }) => ({
    open: options.defaultOpen ?? false,
    exiting: false,
  }),
  api: ({ store, element }) => {
    let toggled = false;
    return {
      toggle() {
        toggled = true;
        const open = !store.get().open;
        store.set({ open, exiting: !open });
      },
      opening: () => (toggled ? "animate" : "mount") as "animate" | "mount",
      trigger: () => element("trigger"),
    };
  },
  slots: (slot) => ({
    trigger: slot({
      attrs: (state, { id }) => ({
        type: "button",
        "aria-expanded": String(state.open),
        "aria-controls": `${id}-panel`,
        ...openAttrs(state.open),
      }),
      press: ({ api }) => api.toggle(),
    }),
    panel: slot({
      present: (state) => state.open || state.exiting,
      attrs: (state, { id }) => ({
        id: `${id}-panel`,
        ...hiddenAttrs(state.open || state.exiting, false),
        ...openAttrs(state.open),
      }),
      bind: (el, { api, store }) =>
        bindPanel(el, {
          size: (el, height) => el.style.setProperty("--ly-panel", height),
          isOpen: () => store.get().open,
          isExiting: () => store.get().exiting,
          isFindable: () => false,
          opening: api.opening,
          reveal: () => {},
          trigger: api.trigger,
          subscribe: store.subscribe,
          settled: () => {},
          exited: () => store.set({ exiting: false }),
        }),
    }),
  }),
});

const Receipt = createParts(receipt, { trigger: "button", panel: "div" });

const orders = [
  {
    id: "4821",
    date: "Nov 14",
    status: "Delivered",
    lines: [
      { item: "Ceramic pour-over", qty: 1, price: 38 },
      { item: "Paper filters", qty: 2, price: 7.5 },
      { item: "Single-origin, 250 g", qty: 1, price: 19 },
    ],
  },
  {
    id: "4790",
    date: "Oct 30",
    status: "Delivered",
    lines: [
      { item: "Gooseneck kettle", qty: 1, price: 64 },
      { item: "Descaler", qty: 1, price: 9 },
    ],
  },
  {
    id: "4702",
    date: "Oct 3",
    status: "Refunded",
    lines: [{ item: "Burr grinder", qty: 1, price: 129 }],
  },
  {
    id: "4655",
    date: "Sep 12",
    status: "Delivered",
    lines: [
      { item: "Glass carafe", qty: 1, price: 24 },
      { item: "Cork coasters", qty: 4, price: 3 },
    ],
  },
];

const money = (amount: number) => `$${amount.toFixed(2)}`;

function Receipts() {
  return (
    <div class="ly-orders">
      <p class="ly-orders-head">Orders</p>
      {orders.map((order, index) => {
        const subtotal = order.lines.reduce(
          (sum, line) => sum + line.qty * line.price,
          0
        );
        const tax = subtotal * 0.08;
        return (
          <Receipt.Root key={order.id} defaultOpen={index === 0}>
            <section class="ly-order">
              <Receipt.Trigger class="ly-order-trigger">
                <span class="ly-order-text">
                  <span class="ly-order-id">Order #{order.id}</span>
                  <span class="ly-order-meta">
                    {order.date} ·{" "}
                    <span data-status={order.status.toLowerCase()}>
                      {order.status}
                    </span>
                  </span>
                </span>
                <span class="ly-order-total">{money(subtotal + tax)}</span>
                <CaretDownIcon
                  size={14}
                  weight="bold"
                  class="ly-order-caret"
                  aria-hidden
                />
              </Receipt.Trigger>
              <Receipt.Panel class="ly-receipt">
                <dl class="ly-receipt-lines">
                  {order.lines.map((line) => (
                    <div key={line.item} class="ly-receipt-line">
                      <dt>
                        {line.item}
                        {line.qty > 1 && (
                          <span class="ly-receipt-qty"> × {line.qty}</span>
                        )}
                      </dt>
                      <dd>{money(line.qty * line.price)}</dd>
                    </div>
                  ))}
                  <div class="ly-receipt-line" data-kind="sum">
                    <dt>Subtotal</dt>
                    <dd>{money(subtotal)}</dd>
                  </div>
                  <div class="ly-receipt-line" data-kind="sum">
                    <dt>Tax</dt>
                    <dd>{money(tax)}</dd>
                  </div>
                  <div class="ly-receipt-line" data-kind="total">
                    <dt>Total</dt>
                    <dd>{money(subtotal + tax)}</dd>
                  </div>
                </dl>
              </Receipt.Panel>
            </section>
          </Receipt.Root>
        );
      })}
    </div>
  );
}

const stackOverlays = createOverlays();
const confirmRemoval = createConfirm({ overlays: stackOverlays });

const peopleSeed = [
  { name: "Amara Diallo", initials: "AD", role: "Can edit" },
  { name: "Kenji Sato", initials: "KS", role: "Can view" },
  { name: "Elif Kaya", initials: "EK", role: "Can view" },
];

function Stack() {
  const people = atom(peopleSeed);
  const sharing = atom(false);
  const menuFor = atom<string | null>(null);
  const asking = atom<string | null>(null);
  let content: HTMLDivElement | null = null;
  const hint = useShortcutHint("mod+backspace");

  async function remove(name: string) {
    asking.set(name);
    const removed = await confirmRemoval({
      title: `Remove ${name}?`,
      description: "They lose access to Q3 report.pdf right away.",
      confirmLabel: "Remove",
    });
    asking.set(null);
    if (!removed) {
      return;
    }
    const row = content?.querySelector(`[data-person="${CSS.escape(name)}"]`);
    const next = (
      row?.nextElementSibling ?? row?.previousElementSibling
    )?.querySelector("button");
    (next ?? content)?.focus();
    people.update((list) => list.filter((person) => person.name !== name));
  }

  watch.once(() =>
    registerShortcut(
      "mod+backspace",
      () => {
        const row =
          document.activeElement?.closest<HTMLElement>("[data-person]");
        if (row?.dataset.person) {
          remove(row.dataset.person);
        }
      },
      { layer: () => content, description: "Remove person" }
    )
  );

  const openLayers = () => {
    const menuPerson = menuFor();
    const askingPerson = asking();
    return [
      sharing() && "Share popover",
      menuPerson && `Role menu · ${menuPerson.split(" ")[0]}`,
      askingPerson && `Confirm · Remove ${askingPerson.split(" ")[0]}?`,
    ].filter((layer): layer is string => !!layer);
  };

  return (
    <div class="ly-stack">
      <div class="ly-file">
        <span class="ly-file-icon" aria-hidden>
          <FilePdfIcon size={20} weight="fill" />
        </span>
        <span class="ly-file-text">
          <span class="ly-file-name">Q3 report.pdf</span>
          <span class="ly-file-meta">
            Shared with {people().length}{" "}
            {people().length === 1 ? "person" : "people"}
          </span>
        </span>
        <Popover
          onOpenChange={(open) => {
            sharing.set(open);
            if (!open) {
              menuFor.set(null);
            }
          }}
        >
          <PopoverTrigger class="b-btn ly-trigger" data-variant="primary">
            Share
          </PopoverTrigger>
          <PopoverContent
            ref={(el) => {
              content = el;
            }}
            class="b-pop ly-share-pop"
            align="end"
            sideOffset={8}
            collisionPadding={12}
          >
            <PopoverTitle class="ly-share-title">Share report</PopoverTitle>
            <PopoverDescription class="ly-share-desc">
              {hint.text()} removes the focused person.
            </PopoverDescription>
            {people().length ? (
              <ul class="ly-people">
                {people().map((person) => (
                  <li
                    key={person.name}
                    class="ly-person"
                    data-person={person.name}
                  >
                    <span class="ly-avatar" aria-hidden>
                      {person.initials}
                    </span>
                    <span class="ly-person-name">{person.name}</span>
                    <Menu
                      onOpenChange={(open) =>
                        menuFor.set(open ? person.name : null)
                      }
                      onAction={(value) => {
                        if (value === "remove") {
                          remove(person.name);
                          return;
                        }
                        people.update((list) =>
                          list.map((other) =>
                            other === person ? { ...other, role: value } : other
                          )
                        );
                      }}
                    >
                      <MenuTrigger
                        class="ly-role"
                        aria-label={`${person.name}: ${person.role}`}
                        aria-keyshortcuts={hint.ariaKeyshortcuts()}
                      >
                        {person.role}
                        <CaretDownIcon size={12} weight="bold" aria-hidden />
                      </MenuTrigger>
                      <MenuContent
                        class="b-pop ly-menu"
                        align="end"
                        sideOffset={4}
                        collisionPadding={12}
                      >
                        <MenuItem value="Can edit" class="b-item">
                          Can edit
                        </MenuItem>
                        <MenuItem value="Can view" class="b-item">
                          Can view
                        </MenuItem>
                        <MenuSeparator class="ly-menu-sep" />
                        <MenuItem value="remove" class="b-item ly-danger">
                          <TrashIcon size={14} weight="bold" aria-hidden />
                          Remove access
                        </MenuItem>
                      </MenuContent>
                    </Menu>
                  </li>
                ))}
              </ul>
            ) : (
              <button
                type="button"
                class="b-btn ly-people-reset"
                onclick={() => people.set(peopleSeed)}
              >
                Invite everyone back
              </button>
            )}
            <div class="ly-host">
              <OverlayHost overlays={stackOverlays} />
            </div>
          </PopoverContent>
        </Popover>
      </div>
      <div class="ly-layers">
        <p class="ly-layers-label">Open layers</p>
        <ol class="ly-layers-list" aria-live="polite">
          {openLayers().length ? (
            openLayers().map((layer, index) => (
              <li
                key={layer}
                class="ly-layer"
                data-top={index === openLayers().length - 1 || undefined}
              >
                {layer}
                {index === openLayers().length - 1 && (
                  <kbd class="ly-esc">Esc</kbd>
                )}
              </li>
            ))
          ) : (
            <li class="ly-layer" data-empty>
              Nothing open
            </li>
          )}
        </ol>
      </div>
    </div>
  );
}

export const tiles: Tile[] = [
  {
    id: "overlays-theme",
    title: "Light, dark or system.",
    blurb: "Themes its preview, and remembers after a reload.",
    size: "large",
    tone: "paper",
    Demo: Theme,
  },
  {
    id: "overlays-split",
    title: "The split remembers.",
    blurb: "Drag it, reload, and it stays put.",
    Demo: Split,
  },
  {
    id: "overlays-player",
    title: "Plays under a modal.",
    blurb: "The player stays live above the dialog.",
    tone: "ink",
    Demo: Player,
  },
  {
    id: "overlays-discard",
    title: "Discard changes?",
    blurb: "Escape asks first. Save and Cancel don’t.",
    tone: "butter",
    Demo: Note,
  },
  {
    id: "overlays-receipt",
    title: "Expand the receipt.",
    blurb: "Each panel animates to its own height.",
    size: "tall",
    Demo: Receipts,
  },
  {
    id: "overlays-stack",
    title: "Escape closes the top.",
    blurb: "Stacked layers close from the top down.",
    size: "wide",
    tone: "sky",
    Demo: Stack,
  },
];
