import {
  bindLayer,
  createPopup,
  definePrimitive,
  popupClose,
  popupContent,
  popupState,
  popupTrigger,
  position,
} from "@ui-sdk/core";
import { popoverPreset } from "@ui-sdk/core/popover";
import { atom, watch } from "ilha";
import type { JSX } from "ilha/jsx-runtime";

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
  createConfirm,
} from "../../src/alert-dialog.tsx";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemIcon,
  CommandItemText,
  CommandList,
  CommandPage,
  CommandShortcut,
  createCommandController,
} from "../../src/command.tsx";
import {
  createDialogController,
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "../../src/dialog.tsx";
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHandle,
  DrawerTitle,
  DrawerTrigger,
} from "../../src/drawer.tsx";
import {
  HoverCard,
  HoverCardArrow,
  HoverCardContent,
  HoverCardTrigger,
} from "../../src/hover-card.tsx";
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuContextTrigger,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIcon,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from "../../src/menu.tsx";
import { Menubar } from "../../src/menubar.tsx";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuLinkIcon,
  NavigationMenuList,
  NavigationMenuTrigger,
  NavigationMenuViewport,
} from "../../src/navigation-menu.tsx";
import {
  Popover,
  PopoverArrow,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "../../src/popover.tsx";
import { createParts } from "../../src/primitive.ts";
import { useShortcut, useShortcutHint } from "../../src/shortcuts.ts";
import {
  createToaster,
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
} from "../../src/toast.tsx";
import {
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipShortcut,
  TooltipTrigger,
} from "../../src/tooltip.tsx";
// Ported from vercel-labs/ui apps/docs/app/sink/tiles/overlays.tsx (Apache-2.0). React -> Ilha; behavior and styling unchanged.
import {
  ArchiveIcon,
  ArrowCounterClockwiseIcon,
  ArrowLeftIcon,
  ArrowSquareOutIcon,
  ArrowsClockwiseIcon,
  BellIcon,
  CalendarBlankIcon,
  CaretDownIcon,
  CaretRightIcon,
  CaretUpIcon,
  ChartLineIcon,
  ChatCircleIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  CreditCardIcon,
  DatabaseIcon,
  DotsThreeIcon,
  EyeIcon,
  FileCodeIcon,
  FileIcon,
  FolderIcon,
  GearIcon,
  GitBranchIcon,
  GitPullRequestIcon,
  HouseIcon,
  KeyIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  ReceiptIcon,
  RocketLaunchIcon,
  TerminalWindowIcon,
  TrashIcon,
  UserPlusIcon,
  UsersIcon,
  WarningIcon,
  XIcon,
} from "../icons";
import type { IconComponent } from "../icons";
import type { Tile } from "../types";

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function Avatar({
  initials,
  size = "md",
}: {
  initials: string;
  size?: "sm" | "md" | "lg";
}) {
  return (
    <span class="ov-avatar" data-size={size} aria-hidden>
      {initials}
    </span>
  );
}

/** Splits a formatted hint into keycaps: "Ctrl+Alt+N" or "⌥⌘N". */
function Keys({ text }: { text: string }) {
  // The hint wraps its keys in bidi isolates (U+2066…U+2069); keep only the visible keys.
  const visible = text.replace(/[\u2066-\u2069]/g, "");
  const keys = visible.includes("+") ? visible.split("+") : [...visible];
  return (
    <span class="ov-keys" aria-hidden>
      {keys.map((key, index) => (
        <kbd key={index} class="ov-kbd">
          {key}
        </kbd>
      ))}
    </span>
  );
}

/* 1. Command palette with pages, always open */

type PaletteEntry = {
  value: string;
  label: string;
  icon: IconComponent;
  page?: string;
  shortcut?: string;
  hint?: string;
};

const paletteSuggested: PaletteEntry[] = [
  {
    value: "deploy",
    label: "Deploy to production",
    icon: RocketLaunchIcon,
    shortcut: "alt+shift+d",
  },
  {
    value: "rollback",
    label: "Roll back last deploy",
    icon: ArrowCounterClockwiseIcon,
    shortcut: "alt+shift+r",
  },
  { value: "logs", label: "Tail production logs", icon: TerminalWindowIcon },
];

const paletteNavigate: PaletteEntry[] = [
  {
    value: "projects",
    label: "Switch project…",
    icon: FolderIcon,
    page: "projects",
    hint: "4",
  },
  {
    value: "people",
    label: "Assign ENG-506 to…",
    icon: UsersIcon,
    page: "people",
  },
  { value: "invoices", label: "Open invoices", icon: CreditCardIcon },
  { value: "invite", label: "Invite to workspace", icon: UserPlusIcon },
];

const paletteProjects = [
  { value: "atlas-api", detail: "Go · iad1" },
  { value: "web-dashboard", detail: "Next.js · edge" },
  { value: "billing-worker", detail: "Rust · queue" },
  { value: "docs-site", detail: "Astro · static" },
];

const palettePeople = [
  { value: "Priya Raman", initials: "PR", detail: "Backend" },
  { value: "Tomás Ortega", initials: "TO", detail: "Payments" },
  { value: "Mei Lin", initials: "ML", detail: "Design systems" },
];

const paletteResults: Record<string, string> = {
  deploy: "Live on production in 38s",
  rollback: "Rolled back to build 2207",
  logs: "Streaming logs from 6 regions",
  invoices: "Opened 3 unpaid invoices",
  invite: "Invite link copied",
};

const pageTitles: Record<string, string> = {
  projects: "Projects",
  people: "Assign",
};

function PaletteItem({ entry }: { entry: PaletteEntry }) {
  const { value, label, icon: ItemIcon, page, shortcut, hint } = entry;
  return (
    <CommandItem
      value={value}
      page={page}
      shortcut={shortcut}
      label={label}
      class="ov-cmd-item"
    >
      <CommandItemIcon class="ov-cmd-icon">
        <ItemIcon size={16} weight="bold" />
      </CommandItemIcon>
      <CommandItemText class="ov-cmd-text">{label}</CommandItemText>
      {hint && <span class="ov-cmd-hint">{hint}</span>}
      {shortcut && <CommandShortcut class="ov-cmd-shortcut" />}
      {page && (
        <CaretRightIcon
          size={16}
          weight="bold"
          class="ov-cmd-caret"
          aria-hidden
        />
      )}
    </CommandItem>
  );
}

function Palette() {
  const command = atom.lazy(() => createCommandController(), {
    snapshot: false,
  });
  const pages = atom<string[]>([]);
  const result = atom("");
  const query = atom("");
  const page = pages().at(-1);

  async function run(value: string) {
    if (value === "back") {
      return command().pop();
    }
    if (page === "projects") {
      result.set(`Switched to ${value}`);
    } else if (page === "people") {
      result.set(`ENG-506 assigned to ${value}`);
    } else if (value === "vercel") {
      result.set("Building on ▲…");
      await wait(900);
      result.set("▲ Ready. Deployed to production in 0.9s");
    } else if (value === "deploy") {
      result.set("Deploying…");
      await wait(1200);
      result.set(paletteResults.deploy);
    } else {
      result.set(paletteResults[value] ?? value);
    }
    if (page) {
      pages.set([]);
    }
  }

  return (
    <Command
      class="ov-cmd"
      controller={command()}
      pages={pages()}
      onPagesChange={(value) => pages.set(value)}
      onAction={run}
      onQueryChange={(value) => query.set(value)}
      loop
    >
      <div class="ov-cmd-search">
        <MagnifyingGlassIcon size={16} weight="bold" aria-hidden />
        {page && <span class="ov-cmd-crumb">{pageTitles[page]}</span>}
        <CommandInput
          aria-label="Search commands"
          placeholder={page ? "Filter…" : "Type a command or search…"}
          class="ov-cmd-input"
        />
      </div>
      <CommandEmpty class="ov-cmd-empty">Nothing matches that.</CommandEmpty>
      <CommandList class="ov-cmd-list">
        <CommandPage>
          <CommandGroup class="ov-cmd-group">
            <CommandGroupLabel class="ov-cmd-label">
              Suggested
            </CommandGroupLabel>
            {paletteSuggested.map((entry) => (
              <PaletteItem key={entry.value} entry={entry} />
            ))}
          </CommandGroup>
          <CommandGroup class="ov-cmd-group">
            <CommandGroupLabel class="ov-cmd-label">Navigate</CommandGroupLabel>
            {paletteNavigate.map((entry) => (
              <PaletteItem key={entry.value} entry={entry} />
            ))}
          </CommandGroup>
          {query().trim().length >= 3 &&
            "vercel".startsWith(query().trim().toLowerCase()) && (
              <CommandItem
                value="vercel"
                label="vercel --prod"
                class="ov-cmd-item"
              >
                <CommandItemIcon class="ov-cmd-icon">
                  <span class="ov-cmd-vercel" aria-hidden>
                    ▲
                  </span>
                </CommandItemIcon>
                <CommandItemText class="ov-cmd-text ov-cmd-mono">
                  vercel --prod
                </CommandItemText>
              </CommandItem>
            )}
        </CommandPage>
        <CommandPage value="projects">
          {paletteProjects.map((project) => (
            <CommandItem
              key={project.value}
              value={project.value}
              class="ov-cmd-item"
            >
              <CommandItemIcon class="ov-cmd-icon">
                <FolderIcon size={16} weight="bold" />
              </CommandItemIcon>
              <CommandItemText class="ov-cmd-text ov-cmd-mono">
                {project.value}
              </CommandItemText>
              <span class="ov-cmd-hint">{project.detail}</span>
            </CommandItem>
          ))}
        </CommandPage>
        <CommandPage value="people">
          {palettePeople.map((person) => (
            <CommandItem
              key={person.value}
              value={person.value}
              class="ov-cmd-item"
            >
              <Avatar initials={person.initials} size="sm" />
              <CommandItemText class="ov-cmd-text">
                {person.value}
              </CommandItemText>
              <span class="ov-cmd-hint">{person.detail}</span>
            </CommandItem>
          ))}
        </CommandPage>
        {page && (
          <CommandItem value="back" class="ov-cmd-item">
            <CommandItemIcon mirror class="ov-cmd-icon">
              <ArrowLeftIcon size={16} weight="bold" />
            </CommandItemIcon>
            Go back
          </CommandItem>
        )}
      </CommandList>
      <footer class="ov-cmd-foot">
        <output class="ov-cmd-result">
          {result() && (
            <span
              key={result()}
              class="ov-cmd-done"
              data-busy={result().endsWith("…") ? "" : undefined}
            >
              <CheckIcon size={13} weight="bold" aria-hidden />
              {result()}
            </span>
          )}
        </output>
        <span class="ov-cmd-keys">
          <span>
            <kbd class="ov-kbd">↵</kbd> Run
          </span>
          {page && (
            <span>
              <kbd class="ov-kbd">⌫</kbd> Back
            </span>
          )}
        </span>
      </footer>
    </Command>
  );
}

/* 2. Dialog with an async close action */

function Invite() {
  const email = atom("");
  const error = atom("");
  const sent = atom<string[]>([]);

  async function send() {
    if (!/^\S+@\S+\.\S+$/.test(email())) {
      error.set("Enter a work email address.");
      throw new Error("invalid");
    }
    error.set("");
    await wait(900);
  }

  return (
    <div class="ov-team">
      <div class="ov-team-avatars">
        <Avatar initials="JB" size="lg" />
        <Avatar initials="AO" size="lg" />
        <Avatar initials="SR" size="lg" />
        <span class="ov-avatar ov-avatar-more" data-size="lg" aria-hidden>
          +{4 + sent().length}
        </span>
      </div>
      <p class="ov-team-name">Helix team</p>
      <p class="ov-team-meta">
        {sent().length
          ? `Invite sent to ${sent().at(-1)}`
          : "7 members · 2 admins"}
      </p>
      <Dialog
        onOpenChange={(open, details) => {
          if (open) {
            email.set("");
            error.set("");
          } else if (details.reason === "action") {
            sent.update((list) => [...list, email()]);
          }
        }}
      >
        <DialogTrigger class="b-btn ov-trigger" data-variant="primary">
          <UserPlusIcon size={16} weight="bold" aria-hidden />
          Invite people
        </DialogTrigger>
        <DialogBackdrop class="ov-backdrop" />
        <DialogContent class="ov-dialog">
          <DialogTitle class="ov-dialog-title">Invite to Helix</DialogTitle>
          <DialogDescription class="ov-dialog-desc">
            They can deploy every Helix project.
          </DialogDescription>
          <label class="ov-field">
            <span class="b-label">Work email</span>
            <input
              class="b-input"
              type="email"
              placeholder="name@helix.dev"
              value={email()}
              aria-invalid={error() ? true : undefined}
              data-invalid={error() ? "" : undefined}
              onchange={(event) => email.set(event.currentTarget.value)}
            />
            {error() && <span class="ov-field-error">{error()}</span>}
          </label>
          <div class="ov-actions">
            <DialogClose class="b-btn">Not now</DialogClose>
            <DialogClose class="b-btn" data-variant="primary" action={send}>
              {(state) => (state.pending ? "Sending…" : "Send invite")}
            </DialogClose>
          </div>
          <DialogClose class="ov-dialog-x" aria-label="Close">
            <XIcon size={16} weight="bold" />
          </DialogClose>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* 3. AlertDialog with a pending destructive action */

function DeleteProject() {
  const deleted = atom(false);
  let restoreEl: HTMLButtonElement | null = null;
  return (
    <div class="ov-project" data-deleted={deleted() || undefined}>
      <div class="ov-project-head">
        <span class="ov-project-icon">
          <ClockIcon size={16} weight="fill" aria-hidden />
        </span>
        <div class="ov-project-text">
          <p class="ov-project-name">legacy-cron</p>
          <p class="ov-project-meta">
            {deleted() ? "Deleted just now" : "Last deploy 41 days ago"}
          </p>
        </div>
      </div>
      <AlertDialog
        pendingAnnouncement="Deleting legacy-cron"
        onOpenChange={(open, details) => {
          if (!open && details.reason === "action") {
            deleted.set(true);
          }
        }}
        onOpenChangeComplete={(open) => {
          if (!open) {
            restoreEl?.focus();
          }
        }}
      >
        {deleted() ? (
          <button
            ref={(el) => {
              restoreEl = el;
            }}
            type="button"
            class="b-btn ov-wide-btn"
            onclick={() => deleted.set(false)}
          >
            <ArrowCounterClockwiseIcon size={16} weight="bold" aria-hidden />
            Restore project
          </button>
        ) : (
          <AlertDialogTrigger class="b-btn ov-wide-btn">
            <TrashIcon size={16} weight="bold" aria-hidden />
            Delete project
          </AlertDialogTrigger>
        )}
        <AlertDialogBackdrop class="ov-backdrop" />
        <AlertDialogContent class="ov-dialog ov-alert">
          <span class="ov-alert-icon">
            <WarningIcon size={16} weight="fill" aria-hidden />
          </span>
          <AlertDialogTitle class="ov-dialog-title">
            Delete legacy-cron?
          </AlertDialogTitle>
          <AlertDialogDescription class="ov-dialog-desc">
            Its 12 deployments and both domains go with it. This can’t be
            undone.
          </AlertDialogDescription>
          <div class="ov-actions">
            <AlertDialogClose class="b-btn">Cancel</AlertDialogClose>
            <AlertDialogClose
              value="confirm"
              class="b-btn ov-destroy"
              action={() => wait(1100)}
            >
              {(state) => (state.pending ? "Deleting…" : "Delete project")}
            </AlertDialogClose>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* 4. createConfirm: await an answer from a row action */

const tokenSeed = [
  { name: "ci-runner", id: "sk_live_…4f2a" },
  { name: "grafana-sync", id: "sk_live_…91cd" },
  { name: "local-dev", id: "sk_test_…07be" },
];

function Tokens() {
  const confirmBox = atom.lazy(
    () => ({ confirm: createConfirm<{ name: string }>() }),
    { snapshot: false }
  );
  const tokens = atom(tokenSeed);
  let resetEl: HTMLButtonElement | null = null;

  async function revoke(name: string, button: HTMLButtonElement) {
    if (!(await confirmBox().confirm({ name }))) {
      return;
    }
    const row = button.closest("li");
    const next = (
      row?.nextElementSibling ?? row?.previousElementSibling
    )?.querySelector("button");
    (next ?? resetEl)?.focus();
    tokens.update((list) => list.filter((token) => token.name !== name));
  }

  return (
    <div class="ov-tokens">
      <p class="ov-tokens-head">
        <KeyIcon size={14} weight="fill" aria-hidden />
        API tokens
      </p>
      {tokens().length ? (
        <ul class="ov-tokens-list">
          {tokens().map((token) => (
            <li key={token.name} class="ov-token">
              <span class="ov-token-text">
                <span class="ov-token-name">{token.name}</span>
                <span class="ov-token-id">{token.id}</span>
              </span>
              <button
                type="button"
                class="b-btn ov-token-revoke"
                onclick={(event) => revoke(token.name, event.currentTarget)}
                aria-label={`Revoke ${token.name}`}
              >
                Revoke
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div class="ov-tokens-empty">
          <p>No active tokens</p>
          <button
            ref={(el) => {
              resetEl = el;
            }}
            type="button"
            class="b-btn"
            onclick={() => tokens.set(tokenSeed)}
          >
            Restore tokens
          </button>
        </div>
      )}
      <AlertDialog controller={confirmBox().confirm.controller}>
        <AlertDialogBackdrop class="ov-backdrop" />
        <AlertDialogContent class="ov-dialog ov-alert">
          {(state) => {
            const name = (state.payload as { name: string } | undefined)?.name;
            return (
              <>
                <span class="ov-alert-icon">
                  <KeyIcon size={14} weight="fill" aria-hidden />
                </span>
                <AlertDialogTitle class="ov-dialog-title">
                  Revoke {name}?
                </AlertDialogTitle>
                <AlertDialogDescription class="ov-dialog-desc">
                  Anything still using this token starts getting 401s right
                  away.
                </AlertDialogDescription>
                <div class="ov-actions">
                  <AlertDialogClose class="b-btn">Keep it</AlertDialogClose>
                  <AlertDialogClose value="confirm" class="b-btn ov-destroy">
                    Revoke token
                  </AlertDialogClose>
                </div>
              </>
            );
          }}
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/* 5. createDialogController: open from code and await a value */

const regionList = [
  { id: "iad1", city: "Washington, D.C.", ms: "18 ms" },
  { id: "sfo1", city: "San Francisco", ms: "64 ms" },
  { id: "fra1", city: "Frankfurt", ms: "97 ms" },
  { id: "hnd1", city: "Tokyo", ms: "152 ms" },
];

function Region() {
  const picker = atom.lazy(() => createDialogController<string, string>(), {
    snapshot: false,
  });
  const region = atom("fra1");
  const moving = atom<string | null>(null);
  const open = atom(false);
  const current = regionList.find((r) => r.id === region())!;

  async function move() {
    const { returnValue } = await picker().open({ payload: region() });
    if (!returnValue || returnValue === region()) {
      return;
    }
    moving.set(returnValue);
    await wait(1400);
    region.set(returnValue);
    moving.set(null);
  }

  return (
    <div class="ov-region">
      <p class="ov-region-lead">
        <DatabaseIcon size={16} weight="fill" aria-hidden />
        pg-main
      </p>
      <p class="ov-region-city">{moving() ? "Migrating…" : current.city}</p>
      <p class="ov-region-meta">
        {moving()
          ? `Copying to ${moving()}, writes paused`
          : `${current.id} · primary · 2.4 GB`}
      </p>
      <button
        type="button"
        class="b-btn ov-trigger"
        aria-haspopup="dialog"
        data-open={open() || undefined}
        disabled={!!moving()}
        onclick={move}
      >
        Move region…
      </button>
      <Dialog controller={picker()} onOpenChange={(value) => open.set(value)}>
        <DialogBackdrop class="ov-backdrop" />
        <DialogContent class="ov-dialog ov-region-dialog">
          {(state) => {
            const region = state.payload as string | undefined;
            return (
              <>
                <DialogTitle class="ov-dialog-title">Move pg-main</DialogTitle>
                <DialogDescription class="ov-dialog-desc">
                  Pick the region nearest your traffic.
                </DialogDescription>
                <div class="ov-region-list">
                  {regionList.map((r) => (
                    <DialogClose
                      key={r.id}
                      value={r.id}
                      class="ov-region-option"
                      data-current={r.id === region || undefined}
                      aria-current={r.id === region ? "true" : undefined}
                    >
                      <span class="ov-region-id">{r.id}</span>
                      <span class="ov-region-name">{r.city}</span>
                      <span class="ov-region-ms">{r.ms}</span>
                      <CheckIcon
                        size={16}
                        weight="bold"
                        class="ov-region-check"
                        aria-hidden
                      />
                    </DialogClose>
                  ))}
                </div>
              </>
            );
          }}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* 6. Drawer with snap points and a handle */

const logLines = [
  ["00:01", "Cloning acme/payments-gateway"],
  ["00:03", "Restored build cache from build 4820"],
  ["00:05", "Installing 412 packages with pnpm"],
  ["00:19", "Running tsc --build"],
  ["00:31", "src/ledger/settle.ts:88 error TS2322"],
  ["00:31", "  Type 'Cents' is not assignable to type 'number'."],
  ["00:32", "Found 1 error in src/ledger/settle.ts"],
  ["00:32", "Command failed with exit code 2"],
  ["00:48", "Build failed. Previous deploy keeps serving."],
];

function BuildLog() {
  const status = atom<"failed" | "queued" | "ready">("failed");
  async function retry() {
    await wait(1000);
    status.set("queued");
    setTimeout(() => status.set("ready"), 2200);
  }
  const label = { failed: "Build failed", queued: "Rebuilding", ready: "Live" }[
    status()
  ];
  return (
    <div class="ov-build">
      <p class="ov-build-status" data-status={status()}>
        <span class="ov-dot" aria-hidden />
        {label}
      </p>
      <p class="ov-build-name">payments-gateway</p>
      <p class="ov-build-meta">Build 4821 · 48s</p>
      <Drawer snapPoints={[0.5, 1]} defaultSnapPoint={0.5}>
        <DrawerTrigger class="b-btn ov-trigger">
          <TerminalWindowIcon size={16} weight="bold" aria-hidden />
          View log
        </DrawerTrigger>
        <DrawerBackdrop class="ov-drawer-backdrop" />
        <DrawerContent class="ov-drawer">
          <DrawerHandle aria-label="Resize log" class="ov-handle" />
          <header class="ov-drawer-head">
            <div>
              <DrawerTitle class="ov-dialog-title">Build 4821</DrawerTitle>
              <DrawerDescription class="ov-dialog-desc">
                payments-gateway failed after 48s.
              </DrawerDescription>
            </div>
            <DrawerClose
              class="b-btn"
              data-variant="primary"
              action={retry}
              disabled={status() !== "failed"}
            >
              {(state) => (state.pending ? "Queuing…" : "Retry build")}
            </DrawerClose>
          </header>
          <ol class="ov-log">
            {logLines.map(([time, text], index) => (
              <li
                key={index}
                data-error={/error|failed|assignable/i.test(text) || undefined}
              >
                <span class="ov-log-time">{time}</span>
                <span>{text}</span>
              </li>
            ))}
          </ol>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

/* 7. Popover with an arrow and a small form */

const releaseSlots = [
  { id: "tonight", day: "Tonight", time: "22:00" },
  { id: "tomorrow", day: "Tomorrow", time: "07:30" },
  { id: "monday", day: "Monday", time: "10:00" },
];

function Schedule() {
  const pick = atom("tomorrow");
  const scheduled = atom<string | null>(null);
  const chosen = releaseSlots.find((slot) => slot.id === scheduled());
  return (
    <div class="ov-release">
      <p class="ov-release-tag">
        <GitPullRequestIcon size={16} weight="fill" aria-hidden />
        Release
      </p>
      <p class="ov-release-version">v2.14.0</p>
      <p class="ov-release-meta">
        {chosen
          ? `Ships ${chosen.day.toLowerCase()} at ${chosen.time}`
          : "12 commits since v2.13.2"}
      </p>
      <Popover>
        <PopoverTrigger class="b-btn ov-trigger">
          <CalendarBlankIcon size={16} weight="bold" aria-hidden />
          {chosen ? "Reschedule" : "Schedule"}
        </PopoverTrigger>
        <PopoverContent
          class="b-pop ov-pop"
          side="bottom"
          sideOffset={10}
          collisionPadding={12}
        >
          <PopoverArrow class="ov-arrow" />
          <PopoverTitle class="ov-pop-title">Ship v2.14.0</PopoverTitle>
          <PopoverDescription class="ov-pop-desc">
            Rolls out to all regions.
          </PopoverDescription>
          <div class="ov-slots" role="radiogroup" aria-label="Release time">
            {releaseSlots.map((slot) => (
              <button
                key={slot.id}
                type="button"
                role="radio"
                aria-checked={pick() === slot.id}
                class="ov-slot"
                onclick={() => pick.set(slot.id)}
              >
                <span>{slot.day}</span>
                <span class="ov-slot-time">{slot.time}</span>
              </button>
            ))}
          </div>
          <PopoverClose
            class="b-btn ov-pop-submit"
            data-variant="primary"
            onclick={() => scheduled.set(pick())}
          >
            Schedule release
          </PopoverClose>
        </PopoverContent>
      </Popover>
    </div>
  );
}

/* 8. Tooltips with shortcut hints, bound with useShortcut */

const diffFiles = [
  { path: "src/api/handlers.ts", add: 24, del: 9 },
  { path: "src/lib/ratelimit.ts", add: 61, del: 0 },
  { path: "test/ratelimit.test.ts", add: 38, del: 2 },
  { path: "package.json", add: 1, del: 1 },
];

function ToolButton({
  label,
  keys,
  onPress,
  pressed,
  children,
}: {
  label: string;
  keys: string;
  onPress: () => void;
  pressed?: boolean;
  children: JSX.Element;
}) {
  return (
    <Tooltip shortcut={keys} delay={300}>
      <TooltipTrigger
        class="ov-tool"
        aria-label={label}
        aria-pressed={pressed}
        onclick={onPress}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent class="ov-tip" sideOffset={8}>
        <TooltipArrow class="ov-tip-arrow" />
        {label}
        <TooltipShortcut class="ov-tip-key" />
      </TooltipContent>
    </Tooltip>
  );
}

function DiffToolbar() {
  const index = atom(0);
  const viewed = atom<number[]>([]);
  const inside = atom(false, { snapshot: false });
  const file = diffFiles[index()];
  const prev = () => index.update((i) => Math.max(0, i - 1));
  const next = () => index.update((i) => Math.min(diffFiles.length - 1, i + 1));
  const toggle = () =>
    viewed.update((list) =>
      list.includes(index())
        ? list.filter((i) => i !== index())
        : [...list, index()]
    );
  const when = () => inside();

  useShortcut("k", prev, { when, description: "Previous file" });
  useShortcut("j", next, { when, description: "Next file" });
  useShortcut("v", toggle, { when, description: "Mark file viewed" });

  return (
    <div
      class="ov-diff"
      onfocus={() => inside.set(true)}
      onblur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          inside.set(false);
        }
      }}
    >
      <div class="ov-diff-bar" role="toolbar" aria-label="Review">
        <ToolButton label="Previous file" keys="k" onPress={prev}>
          <CaretUpIcon size={16} weight="bold" />
        </ToolButton>
        <ToolButton label="Next file" keys="j" onPress={next}>
          <CaretDownIcon size={16} weight="bold" />
        </ToolButton>
        <span class="ov-diff-sep" aria-hidden />
        <ToolButton
          label="Mark viewed"
          keys="v"
          onPress={toggle}
          pressed={viewed().includes(index())}
        >
          <EyeIcon size={16} weight="bold" />
        </ToolButton>
        <span class="ov-diff-count">
          {index() + 1} / {diffFiles.length}
        </span>
      </div>
      <p class="ov-diff-path" aria-live="polite">
        {file.path}
      </p>
      <p class="ov-diff-stats">
        <span class="ov-diff-add">+{file.add}</span>
        <span class="ov-diff-del">−{file.del}</span>
        <span class="ov-diff-viewed">{viewed().length} of 4 viewed</span>
      </p>
      <div class="ov-diff-progress" aria-hidden>
        {diffFiles.map((_, i) => (
          <span
            key={i}
            data-viewed={viewed().includes(i) || undefined}
            data-current={i === index() || undefined}
          />
        ))}
      </div>
    </div>
  );
}

/* 9. useShortcut with platform-aware hints */

const quickKeys = [
  { keys: "mod+alt+n", label: "New branch", result: "Created feat/usage-caps" },
  {
    keys: "mod+alt+p",
    label: "Deploy preview",
    result: "Preview queued for pr-318",
  },
  {
    keys: "alt+shift+i",
    label: "Invite teammate",
    result: "Invite link ready to paste",
  },
];

function QuickKey({
  item,
  onRun,
  hit,
}: {
  item: (typeof quickKeys)[number];
  onRun: () => void;
  hit: boolean;
}) {
  const hint = useShortcutHint(item.keys);
  useShortcut(item.keys, onRun, { description: item.label });
  return (
    <button
      type="button"
      class="ov-quick"
      data-hit={hit || undefined}
      aria-keyshortcuts={hint.ariaKeyshortcuts()}
      onclick={onRun}
    >
      <span>{item.label}</span>
      <Keys text={hint.text()} />
    </button>
  );
}

function QuickKeys() {
  const last = atom<number | null>(null);
  const flash = atom(0);
  watch(flash, () => {
    if (!flash()) {
      return;
    }
    const id = setTimeout(() => flash.set(0), 650);
    return () => clearTimeout(id);
  });
  const l = last();
  return (
    <div class="ov-quickkeys">
      {quickKeys.map((item, index) => (
        <QuickKey
          key={item.keys}
          item={item}
          hit={flash() > 0 && l === index}
          onRun={() => {
            last.set(index);
            flash.update((n) => n + 1);
          }}
        />
      ))}
      <output class="ov-quick-out">
        {l === null ? "Works from anywhere on the page" : quickKeys[l].result}
      </output>
    </div>
  );
}

/* 10. HoverCard on a mention */

function Mention() {
  return (
    <article class="ov-comment">
      <header class="ov-comment-head">
        <Avatar initials="RS" />
        <span class="ov-comment-who">Ravi Shah</span>
        <span class="ov-comment-when">4m</span>
      </header>
      <div class="ov-comment-body">
        Retry budgets are per tenant now.{" "}
        <HoverCard delay={250}>
          <HoverCardTrigger
            href="#lena-fischer"
            class="ov-mention"
            onclick={(event: MouseEvent) => event.preventDefault()}
          >
            @lena
          </HoverCardTrigger>
          <HoverCardContent
            class="b-pop ov-card"
            sideOffset={10}
            collisionPadding={12}
          >
            <HoverCardArrow class="ov-arrow" />
            <div class="ov-card-head">
              <Avatar initials="LF" size="lg" />
              <div>
                <div class="ov-card-name">Lena Fischer</div>
                <div class="ov-card-role">Platform · Berlin</div>
              </div>
            </div>
            <div class="ov-card-row">
              <ClockIcon size={14} weight="fill" aria-hidden />
              16:42 local time
            </div>
            <div class="ov-card-row ov-card-oncall">
              <span class="ov-dot" aria-hidden />
              On call until Friday
            </div>
          </HoverCardContent>
        </HoverCard>{" "}
        can you sanity-check the alert thresholds?
      </div>
    </article>
  );
}

/* 11. Row menus with submenus, each trigger wearing a tooltip */

const deployRows = [
  {
    sha: "d8f3a1c",
    message: "Cap webhook backoff at 30s",
    branch: "main",
    status: "Ready",
    age: "2m",
    prod: true,
  },
  {
    sha: "41be09f",
    message: "Spend limits on the billing page",
    branch: "feat/spend-limits",
    status: "Building",
    age: "6m",
    prod: false,
  },
  {
    sha: "9c27e4d",
    message: "Move sessions to Redis 7",
    branch: "infra/redis-7",
    status: "Error",
    age: "1h",
    prod: false,
  },
];

const deployActions: Record<string, (sha: string) => string> = {
  visit: (sha) => `Opened preview for ${sha}`,
  redeploy: (sha) => `Redeploying ${sha}`,
  promote: (sha) => `Promoted ${sha} to production`,
  "copy-url": (sha) => `Copied ${sha}.preview.relay.app`,
  "copy-sha": (sha) => `Copied ${sha}`,
  "copy-branch": () => "Copied branch name",
  logs: (sha) => `Opened logs for ${sha}`,
};

function Deploys() {
  const note = atom("");
  return (
    <div class="ov-deploys">
      <div class="ov-deploys-head">
        <p class="ov-deploys-title">Deployments</p>
        <output class="ov-deploys-note">{note()}</output>
      </div>
      <ul class="ov-deploys-list">
        {deployRows.map((row) => (
          <li key={row.sha} class="ov-deploy">
            <span
              class="ov-deploy-status"
              data-status={row.status.toLowerCase()}
            >
              <span class="ov-dot" aria-hidden />
              {row.status}
            </span>
            <span class="ov-deploy-msg">
              <span class="ov-deploy-text">{row.message}</span>
              <span class="ov-deploy-sha">{row.sha}</span>
            </span>
            <span class="ov-deploy-branch">
              <GitBranchIcon size={14} weight="bold" aria-hidden />
              {row.branch}
            </span>
            <span class="ov-deploy-age">{row.age}</span>
            <Menu
              onAction={(value) =>
                note.set(deployActions[value]?.(row.sha) ?? "")
              }
            >
              <Tooltip delay={400}>
                <MenuTrigger
                  render={(props) => (
                    <TooltipTrigger
                      {...props}
                      class="ov-dots"
                      aria-label={`Actions for ${row.sha}`}
                    />
                  )}
                >
                  <DotsThreeIcon size={16} weight="bold" />
                </MenuTrigger>
                <TooltipContent class="ov-tip" side="top" sideOffset={6}>
                  More actions
                </TooltipContent>
              </Tooltip>
              <MenuContent
                class="b-pop ov-menu"
                align="end"
                sideOffset={6}
                collisionPadding={12}
              >
                <MenuItem value="visit" class="b-item ov-menu-item">
                  <MenuItemIcon class="ov-menu-icon">
                    <ArrowSquareOutIcon size={14} weight="bold" />
                  </MenuItemIcon>
                  Visit preview
                </MenuItem>
                <MenuItem value="redeploy" class="b-item ov-menu-item">
                  <MenuItemIcon class="ov-menu-icon">
                    <ArrowsClockwiseIcon size={14} weight="bold" />
                  </MenuItemIcon>
                  Redeploy
                </MenuItem>
                <MenuItem
                  value="promote"
                  class="b-item ov-menu-item"
                  disabled={row.prod}
                >
                  <MenuItemIcon class="ov-menu-icon">
                    <RocketLaunchIcon size={14} weight="bold" />
                  </MenuItemIcon>
                  Promote to production
                </MenuItem>
                <MenuSub>
                  <MenuSubTrigger class="b-item ov-menu-item">
                    <MenuItemIcon class="ov-menu-icon">
                      <CopyIcon size={14} weight="bold" />
                    </MenuItemIcon>
                    Copy
                    <CaretRightIcon
                      size={14}
                      weight="bold"
                      class="ov-menu-caret"
                      aria-hidden
                    />
                  </MenuSubTrigger>
                  <MenuSubContent class="b-pop ov-menu" collisionPadding={12}>
                    <MenuItem value="copy-url" class="b-item ov-menu-item">
                      Preview URL
                    </MenuItem>
                    <MenuItem value="copy-sha" class="b-item ov-menu-item">
                      Commit SHA
                    </MenuItem>
                    <MenuItem value="copy-branch" class="b-item ov-menu-item">
                      Branch name
                    </MenuItem>
                  </MenuSubContent>
                </MenuSub>
                <MenuSeparator class="ov-menu-sep" />
                <MenuItem value="logs" class="b-item ov-menu-item">
                  <MenuItemIcon class="ov-menu-icon">
                    <TerminalWindowIcon size={14} weight="bold" />
                  </MenuItemIcon>
                  Runtime logs
                </MenuItem>
              </MenuContent>
            </Menu>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* 12. Context menu on file rows */

const treeSeed = ["Dockerfile", "deploy.yml", "schema.prisma", "README.md"];

function FileTree() {
  const files = atom(treeSeed);
  const note = atom("Right-click a file");

  function act(value: string, file: string) {
    if (value === "copy") {
      note.set(`Copied infra/${file}`);
    }
    if (value === "open") {
      note.set(`Opened ${file}`);
    }
    if (value === "duplicate") {
      const dot = file.lastIndexOf(".");
      const copy =
        dot > 0
          ? `${file.slice(0, dot)}-copy${file.slice(dot)}`
          : `${file}-copy`;
      files.update((list) =>
        list.includes(copy)
          ? list
          : list.flatMap((f) => (f === file ? [f, copy] : [f]))
      );
      note.set(`Duplicated ${file}`);
    }
    if (value === "trash") {
      files.update((list) => list.filter((f) => f !== file));
      note.set(`Moved ${file} to trash`);
    }
  }

  return (
    <div class="ov-tree">
      <p class="ov-tree-head">
        <FolderIcon size={14} weight="fill" aria-hidden />
        infra
        <span class="ov-tree-hint">
          or focus and <kbd class="ov-kbd">⇧F10</kbd>
        </span>
      </p>
      <Menu>
        <ul class="ov-tree-list">
          {files().map((file) => (
            <li key={file}>
              <MenuContextTrigger
                payload={file}
                tabindex={0}
                class="ov-tree-row"
              >
                <FileCodeIcon size={14} weight="fill" aria-hidden />
                {file}
              </MenuContextTrigger>
            </li>
          ))}
          {files().length === 0 && (
            <li>
              <button
                type="button"
                class="b-btn ov-tree-reset"
                onclick={() => files.set(treeSeed)}
              >
                Restore files
              </button>
            </li>
          )}
        </ul>
        <MenuContent class="b-pop ov-menu">
          {(state) => {
            const file = String(state.payload ?? "");
            return (
              <MenuGroup>
                <MenuGroupLabel class="ov-menu-label">{file}</MenuGroupLabel>
                <MenuItem
                  class="b-item ov-menu-item"
                  onSelect={() => act("open", file)}
                >
                  <MenuItemIcon class="ov-menu-icon">
                    <FileIcon size={14} weight="bold" />
                  </MenuItemIcon>
                  Open
                </MenuItem>
                <MenuItem
                  class="b-item ov-menu-item"
                  onSelect={() => act("copy", file)}
                >
                  <MenuItemIcon class="ov-menu-icon">
                    <CopyIcon size={14} weight="bold" />
                  </MenuItemIcon>
                  Copy path
                </MenuItem>
                <MenuItem
                  class="b-item ov-menu-item"
                  onSelect={() => act("duplicate", file)}
                >
                  <MenuItemIcon class="ov-menu-icon">
                    <FileCodeIcon size={14} weight="bold" />
                  </MenuItemIcon>
                  Duplicate
                </MenuItem>
                <MenuSeparator class="ov-menu-sep" />
                <MenuItem
                  class="b-item ov-menu-item"
                  onSelect={() => act("trash", file)}
                >
                  <MenuItemIcon class="ov-menu-icon">
                    <TrashIcon size={14} weight="bold" />
                  </MenuItemIcon>
                  Move to trash
                </MenuItem>
              </MenuGroup>
            );
          }}
        </MenuContent>
      </Menu>
      <output class="ov-tree-note">{note()}</output>
    </div>
  );
}

/* 13. Menu item that opens a dialog through its controller */

function BranchRename() {
  const rename = atom.lazy(() => createDialogController<undefined, string>(), {
    snapshot: false,
  });
  const branch = atom("feat/usage-alerts");
  const draft = atom(branch());
  const note = atom("3 commits ahead of develop");

  async function startRename() {
    draft.set(branch());
    const { returnValue } = await rename().open();
    const clean = draft().trim().replace(/\s+/g, "-");
    if (returnValue === "save" && clean && clean !== branch()) {
      branch.set(clean);
      note.set("Renamed on origin");
    }
  }

  return (
    <div class="ov-branch">
      <div class="ov-branch-card">
        <span class="ov-branch-icon">
          <GitBranchIcon size={16} weight="bold" aria-hidden />
        </span>
        <span class="ov-branch-text">
          <span class="ov-branch-name">{branch()}</span>
          <span class="ov-branch-meta">{note()}</span>
        </span>
        <span class="ov-branch-pr">
          <GitPullRequestIcon size={16} weight="bold" aria-hidden />
          Draft pull request · 2 reviewers
        </span>
        <Menu
          onAction={(value) => {
            if (value === "copy") {
              note.set("Name copied");
            }
            if (value === "compare") {
              note.set("+148 −31 against develop");
            }
          }}
        >
          <MenuTrigger class="ov-dots" aria-label="Branch actions">
            <DotsThreeIcon size={16} weight="bold" />
          </MenuTrigger>
          <MenuContent class="b-pop ov-menu" align="end" sideOffset={6}>
            <MenuItem class="b-item ov-menu-item" onSelect={startRename}>
              <MenuItemIcon class="ov-menu-icon">
                <PencilSimpleIcon size={16} weight="bold" />
              </MenuItemIcon>
              Rename…
            </MenuItem>
            <MenuItem value="copy" class="b-item ov-menu-item">
              <MenuItemIcon class="ov-menu-icon">
                <CopyIcon size={16} weight="bold" />
              </MenuItemIcon>
              Copy name
            </MenuItem>
            <MenuItem value="compare" class="b-item ov-menu-item">
              <MenuItemIcon class="ov-menu-icon">
                <GitPullRequestIcon size={16} weight="bold" />
              </MenuItemIcon>
              Compare with develop
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>
      <Dialog controller={rename()}>
        <DialogBackdrop class="ov-backdrop" />
        <DialogContent class="ov-dialog">
          <DialogTitle class="ov-dialog-title">Rename branch</DialogTitle>
          <DialogDescription class="ov-dialog-desc">
            Open pull requests follow the new name.
          </DialogDescription>
          <label class="ov-field">
            <span class="b-label">Branch name</span>
            <input
              class="b-input ov-mono-input"
              value={draft()}
              spellcheck={false}
              onchange={(event) => draft.set(event.currentTarget.value)}
            />
          </label>
          <div class="ov-actions">
            <DialogClose class="b-btn">Keep current</DialogClose>
            <DialogClose value="save" class="b-btn" data-variant="primary">
              Rename
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* 14. Menubar with submenus, checkbox and radio items */

const codeLines = [
  "export async function GET(req: Request, { params }: Ctx) {",
  "  const project = await db.project.findUnique({ where: { slug: params.slug } })",
  "  if (!project) return notFound()",
  '  return Response.json(project, { headers: cache("5m") })',
];

const menubarResults: Record<string, string> = {
  "new-file": "New file",
  save: "Saved route.ts",
  "recent-routes": "Opened api/projects.ts",
  "recent-app": "Opened web/layout.tsx",
  "recent-tf": "Opened infra/main.tf",
  undo: "Undid change",
  redo: "Redid change",
  find: "Searching project",
  staging: "Shipping to staging",
  release: "Releasing to everyone",
  revert: "Reverted to 1.8.3",
};

function MenuShell({
  label,
  children,
}: {
  label: string;
  children: JSX.Element;
}) {
  return (
    <>
      <MenuTrigger class="ov-mb-trigger">{label}</MenuTrigger>
      <MenuContent class="b-pop ov-menu" sideOffset={6} collisionPadding={12}>
        {children}
      </MenuContent>
    </>
  );
}

function CheckItem({
  value,
  checked,
  onChange,
  children,
}: {
  value: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: JSX.Element;
}) {
  return (
    <MenuCheckboxItem
      value={value}
      checked={checked}
      onCheckedChange={onChange}
      class="b-item ov-menu-item"
    >
      <MenuItemIndicator keepMounted class="ov-check">
        <CheckIcon size={14} weight="bold" />
      </MenuItemIndicator>
      {children}
    </MenuCheckboxItem>
  );
}

function Editor() {
  const minimap = atom(true);
  const wrap = atom(false);
  const numbers = atom(true);
  const density = atom("comfortable");
  const last = atom("route.ts");
  const onAction = (value: string) => last.set(menubarResults[value] ?? value);

  return (
    <div class="ov-ide">
      <div class="ov-ide-bar">
        <span class="ov-wordmark">relay</span>
        <Menubar aria-label="Editor" class="ov-menubar">
          <Menu onAction={onAction}>
            <MenuShell label="File">
              <MenuItem
                value="new-file"
                shortcut="mod+n"
                class="b-item ov-menu-item"
              >
                New file
              </MenuItem>
              <MenuSub>
                <MenuSubTrigger class="b-item ov-menu-item">
                  Open recent
                  <CaretRightIcon
                    size={14}
                    weight="bold"
                    class="ov-menu-caret"
                    aria-hidden
                  />
                </MenuSubTrigger>
                <MenuSubContent class="b-pop ov-menu" collisionPadding={12}>
                  <MenuItem
                    value="recent-routes"
                    class="b-item ov-menu-item ov-mono-item"
                  >
                    api/projects.ts
                  </MenuItem>
                  <MenuItem
                    value="recent-app"
                    class="b-item ov-menu-item ov-mono-item"
                  >
                    web/layout.tsx
                  </MenuItem>
                  <MenuItem
                    value="recent-tf"
                    class="b-item ov-menu-item ov-mono-item"
                  >
                    infra/main.tf
                  </MenuItem>
                </MenuSubContent>
              </MenuSub>
              <MenuSeparator class="ov-menu-sep" />
              <MenuItem
                value="save"
                shortcut="mod+s"
                class="b-item ov-menu-item"
              >
                Save
              </MenuItem>
            </MenuShell>
          </Menu>
          <Menu onAction={onAction}>
            <MenuShell label="Edit">
              <MenuItem
                value="undo"
                shortcut="mod+z"
                class="b-item ov-menu-item"
              >
                Undo
              </MenuItem>
              <MenuItem
                value="redo"
                shortcut="mod+shift+z"
                class="b-item ov-menu-item"
              >
                Redo
              </MenuItem>
              <MenuSeparator class="ov-menu-sep" />
              <MenuItem
                value="find"
                shortcut="mod+shift+f"
                class="b-item ov-menu-item"
              >
                Find in project
              </MenuItem>
            </MenuShell>
          </Menu>
          <Menu>
            <MenuShell label="View">
              <CheckItem
                value="minimap"
                checked={minimap()}
                onChange={(checked) => minimap.set(checked)}
              >
                Minimap
              </CheckItem>
              <CheckItem
                value="wrap"
                checked={wrap()}
                onChange={(checked) => wrap.set(checked)}
              >
                Word wrap
              </CheckItem>
              <CheckItem
                value="numbers"
                checked={numbers()}
                onChange={(checked) => numbers.set(checked)}
              >
                Line numbers
              </CheckItem>
              <MenuSeparator class="ov-menu-sep" />
              <MenuRadioGroup
                value={density()}
                onValueChange={(value) => density.set(value)}
              >
                <MenuGroupLabel class="ov-menu-label">Density</MenuGroupLabel>
                {["Compact", "Comfortable"].map((option) => (
                  <MenuRadioItem
                    key={option}
                    value={option.toLowerCase()}
                    class="b-item ov-menu-item"
                  >
                    <span class="ov-check">
                      <MenuItemIndicator class="ov-radio-dot" />
                    </span>
                    {option}
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuShell>
          </Menu>
          <Menu onAction={onAction}>
            <MenuShell label="Deploy">
              <MenuItem value="staging" class="b-item ov-menu-item">
                Ship to staging
              </MenuItem>
              <MenuItem value="release" class="b-item ov-menu-item">
                Release to everyone
              </MenuItem>
              <MenuSeparator class="ov-menu-sep" />
              <MenuItem value="revert" class="b-item ov-menu-item">
                Revert last release…
              </MenuItem>
            </MenuShell>
          </Menu>
        </Menubar>
        <output class="ov-ide-status">{last()}</output>
      </div>
      <div
        class="ov-code"
        data-density={density()}
        data-wrap={wrap() || undefined}
      >
        <ol class="ov-code-lines" data-numbers={numbers() || undefined}>
          {codeLines.map((line, index) => (
            <li key={index}>
              <code>{line}</code>
            </li>
          ))}
        </ol>
        {minimap() && (
          <div class="ov-minimap" aria-hidden>
            {[86, 100, 44, 78, 30, 62, 92, 50].map((width, index) => (
              <span key={index} style={{ width: `${width}%` }} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* 15. Vertical NavigationMenu in a sidebar */

type SideEntry = { name: string; detail: string };

const sideProjects: SideEntry[] = [
  { name: "storefront", detail: "Production · 3 regions" },
  { name: "inventory-sync", detail: "Cron · every 5 min" },
  { name: "partner-portal", detail: "Preview · pr-77" },
  { name: "data-warehouse", detail: "Paused" },
];

const sideDeploys: SideEntry[] = [
  { name: "Production", detail: "Live since 08:14" },
  { name: "Preview", detail: "11 open branches" },
  { name: "Rollbacks", detail: "Last one Tuesday" },
];

const sideTeam: SideEntry[] = [
  { name: "Members", detail: "14 people" },
  { name: "Roles and access", detail: "4 roles" },
  { name: "Invitations", detail: "3 pending" },
];

function SideLink({
  id,
  active,
  onGo,
  children,
}: {
  id: string;
  active: string;
  onGo: (id: string) => void;
  children: JSX.Element;
}) {
  return (
    <NavigationMenuLink
      href={`#${id}`}
      current={active === id}
      class="ov-side-link"
      onclick={(event: MouseEvent) => {
        event.preventDefault();
        onGo(id);
      }}
    >
      {children}
    </NavigationMenuLink>
  );
}

function Sidebar() {
  const active = atom("overview");
  const top: { id: string; label: string; icon: IconComponent }[] = [
    { id: "overview", label: "Overview", icon: HouseIcon },
    { id: "usage", label: "Usage", icon: ChartLineIcon },
    { id: "settings", label: "Settings", icon: GearIcon },
  ];
  const link = ({ id, label, icon: LinkIcon }: (typeof top)[number]) => (
    <NavigationMenuItem key={id}>
      <SideLink id={id} active={active()} onGo={(id) => active.set(id)}>
        <NavigationMenuLinkIcon class="ov-side-icon">
          <LinkIcon size={16} weight="bold" />
        </NavigationMenuLinkIcon>
        {label}
      </SideLink>
    </NavigationMenuItem>
  );
  const section = (
    value: string,
    label: string,
    SectionIcon: IconComponent,
    items: SideEntry[]
  ) => (
    <NavigationMenuItem value={value}>
      <NavigationMenuTrigger
        class="ov-side-link ov-side-trigger"
        data-current={items.some((item) => item.name === active()) || undefined}
      >
        <span class="ov-side-icon">
          <SectionIcon size={16} weight="bold" aria-hidden />
        </span>
        {label}
        <CaretRightIcon
          size={16}
          weight="bold"
          class="ov-side-caret"
          aria-hidden
        />
      </NavigationMenuTrigger>
      <NavigationMenuContent class="ov-side-panel">
        <p class="ov-side-panel-title">{label}</p>
        <ul>
          {items.map((item) => (
            <li key={item.name}>
              <SideLink
                id={item.name}
                active={active()}
                onGo={(id) => active.set(id)}
              >
                <span class="ov-side-panel-name">{item.name}</span>
                <span class="ov-side-panel-detail">{item.detail}</span>
              </SideLink>
            </li>
          ))}
        </ul>
      </NavigationMenuContent>
    </NavigationMenuItem>
  );

  return (
    <div class="ov-side">
      <div class="ov-side-ws">
        <span class="ov-side-ws-text">
          <span class="ov-side-ws-name">Northwind</span>
          <span class="ov-side-ws-plan">Pro workspace</span>
        </span>
      </div>
      <NavigationMenu
        aria-label="Workspace"
        orientation="vertical"
        class="ov-side-nav"
        delay={120}
      >
        <NavigationMenuList class="ov-side-list">
          {link(top[0])}
          {section("projects", "Projects", FolderIcon, sideProjects)}
          {section("deploys", "Deployments", RocketLaunchIcon, sideDeploys)}
          {section("team", "Team", UsersIcon, sideTeam)}
          {link(top[1])}
          {link(top[2])}
        </NavigationMenuList>
        <NavigationMenuViewport
          class="ov-side-viewport"
          sideOffset={12}
          align="start"
          collisionPadding={12}
        />
      </NavigationMenu>
      <div class="ov-side-user">
        <Avatar initials="DA" />
        <span class="ov-side-ws-text">
          <span class="ov-side-user-name">Diego Alvarez</span>
          <span class="ov-side-user-role">Owner</span>
        </span>
      </div>
    </div>
  );
}

/* 16. Stacked toasts with an Undo action */

const inboxSeed: { id: string; icon: IconComponent; title: string }[] = [
  {
    id: "approve",
    icon: GitPullRequestIcon,
    title: "Noor Haddad approved pr-312",
  },
  { id: "invoice", icon: ReceiptIcon, title: "Invoice INV-2041 is due Friday" },
  {
    id: "staging",
    icon: RocketLaunchIcon,
    title: "Staging deploy finished in 52s",
  },
];

function Inbox() {
  const toaster = atom.lazy(() => ({
    send: createToaster({ duration: 6000 }),
  }));
  const items = atom(inboxSeed);
  watch.once(() => () => {
    toaster().send.dismiss();
  });

  function restore(id: string) {
    items.update((list) =>
      inboxSeed.filter(
        (item) => item.id === id || list.some((i) => i.id === item.id)
      )
    );
  }

  function archive(item: (typeof inboxSeed)[number]) {
    items.update((list) => list.filter((i) => i.id !== item.id));
    toaster().send("Archived", {
      id: item.id,
      description: item.title,
      action: {
        label: "Undo",
        onAction: () => restore(item.id),
        dismiss: true,
      },
    });
  }

  return (
    <div class="ov-inbox">
      <p class="ov-inbox-head">
        <BellIcon size={14} weight="fill" aria-hidden />
        Inbox
        <span class="ov-inbox-count">{items().length}</span>
      </p>
      {items().length ? (
        <ul class="ov-inbox-list">
          {items().map((item) => (
            <li key={item.id} class="ov-inbox-row">
              <item.icon
                size={14}
                weight="fill"
                class="ov-inbox-icon"
                aria-hidden
              />
              <span class="ov-inbox-title">{item.title}</span>
              <button
                type="button"
                class="ov-inbox-archive"
                aria-label={`Archive: ${item.title}`}
                onclick={() => archive(item)}
              >
                <ArchiveIcon size={14} weight="bold" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div class="ov-inbox-zero">
          <p>All caught up</p>
          <p class="ov-inbox-zero-note">Zero inbox, zero config ▲</p>
          <button
            type="button"
            class="b-btn"
            onclick={() => items.set(inboxSeed)}
          >
            Bring them back
          </button>
        </div>
      )}
      <ToastRegion
        toaster={toaster().send}
        side="bottom"
        align="end"
        maxVisible={3}
        class="ov-toasts"
      >
        {() => (
          <Toast class="ov-toast">
            <div class="ov-toast-text">
              <ToastTitle class="ov-toast-title" />
              <ToastDescription class="ov-toast-desc" />
            </div>
            <ToastAction class="b-btn ov-toast-undo" />
            <ToastClose class="ov-toast-x" aria-label="Dismiss">
              <XIcon size={14} weight="bold" />
            </ToastClose>
          </Toast>
        )}
      </ToastRegion>
    </div>
  );
}

/* 17. A popup of our own: definePrimitive + createPopup */

const statusPopup = definePrimitive({
  name: "ov-status",
  options: { defaultOpen: "boolean" },
  state: (options: { defaultOpen?: boolean }) => popupState(options),
  api: (context) => createPopup(context, { preset: popoverPreset }),
  slots: (slot) => ({
    trigger: popupTrigger(slot),
    content: popupContent(slot),
    close: popupClose(slot),
  }),
});

const StatusPopup = createParts(statusPopup, {
  trigger: "button",
  content: "div",
  close: "button",
});

const presence = [
  { id: "available", label: "Available", until: "" },
  { id: "focus", label: "Focusing", until: "until 15:00" },
  { id: "meeting", label: "In a meeting", until: "for 45 min" },
  { id: "away", label: "Away", until: "back Monday" },
];

function Presence() {
  const status = atom("focus");
  const current = presence.find((p) => p.id === status())!;
  return (
    <div class="ov-presence">
      <div class="ov-presence-who">
        <span class="ov-presence-avatar">
          <Avatar initials="HN" size="lg" />
          <span class="ov-presence-dot" data-status={status()} aria-hidden />
        </span>
        <span class="ov-presence-text">
          <span class="ov-presence-name">Hana Novak</span>
          <span class="ov-presence-role">Infra · Prague</span>
        </span>
      </div>
      <StatusPopup.Root>
        <StatusPopup.Trigger class="b-btn ov-trigger ov-presence-trigger">
          <span
            class="ov-presence-dot ov-presence-dot-inline"
            data-status={status()}
            aria-hidden
          />
          {current.label}
          {current.until && (
            <span class="ov-presence-until">{current.until}</span>
          )}
          <CaretDownIcon size={14} weight="bold" aria-hidden />
        </StatusPopup.Trigger>
        <StatusPopup.Content
          class="b-pop ov-presence-pop"
          aria-label="Set status"
        >
          {presence.map((p) => (
            <StatusPopup.Close
              key={p.id}
              class="b-item ov-presence-option"
              aria-pressed={p.id === status()}
              onclick={() => status.set(p.id)}
            >
              <span
                class="ov-presence-dot ov-presence-dot-inline"
                data-status={p.id}
                aria-hidden
              />
              <span class="ov-presence-label">{p.label}</span>
              {p.until && <span class="ov-presence-until">{p.until}</span>}
            </StatusPopup.Close>
          ))}
        </StatusPopup.Content>
      </StatusPopup.Root>
    </div>
  );
}

/* 18. position + bindLayer: a comment bubble pinned to a line */

const backoffLines = [
  { n: 12, kind: "", code: "export function nextDelay(attempt: number) {" },
  { n: 13, kind: "del", code: "  return BASE_MS * 2 ** attempt" },
  { n: 14, kind: "add", code: "  const raw = BASE_MS * 2 ** attempt" },
  { n: 15, kind: "add", code: "  return Math.min(raw, MAX_MS) + jitter()" },
  { n: 16, kind: "", code: "}" },
];

function LineComments() {
  const openLine = atom<number | null>(null);
  const draft = atom("");
  const notes = atom<Record<number, string>>({
    15: "Jitter fixes the thundering herd.",
  });
  const anchors = atom(new Map<number, HTMLButtonElement>(), {
    snapshot: false,
  });
  let bubbleEl: HTMLDivElement | null = null;

  watch(openLine, () => {
    if (openLine() === null) {
      return;
    }
    const el = bubbleEl;
    const anchor = anchors().get(openLine()!);
    if (!el || !anchor) {
      return;
    }
    const stopLayer = bindLayer(el, {
      topLayer: true,
      contains: (target) => anchor.contains(target),
      onDismiss: (reason) => {
        openLine.set(null);
        if (reason === "escape-key") {
          anchor.focus();
        }
      },
    });
    const stopPosition = position(anchor, el, {
      side: "bottom",
      align: "end",
      sideOffset: 6,
      collisionPadding: 12,
    });
    el.querySelector("textarea")?.focus();
    return () => {
      stopPosition();
      stopLayer();
    };
  });

  function post() {
    if (openLine() === null) {
      return;
    }
    const line = openLine()!;
    if (draft().trim()) {
      notes.update((all) => ({ ...all, [line]: draft().trim() }));
    }
    openLine.set(null);
    anchors().get(line)?.focus();
  }

  return (
    <div class="ov-lines">
      <p class="ov-lines-file">src/queue/backoff.ts</p>
      <ol class="ov-lines-code">
        {backoffLines.map((line) => (
          <li key={line.n} data-kind={line.kind || undefined}>
            <button
              type="button"
              class="ov-line"
              ref={(el) => {
                if (el) {
                  anchors().set(line.n, el);
                } else {
                  anchors().delete(line.n);
                }
              }}
              aria-expanded={openLine() === line.n}
              aria-label={`Line ${line.n}: ${line.code.trim()}. Comment`}
              data-open={openLine() === line.n || undefined}
              onclick={() => {
                draft.set(notes()[line.n] ?? "");
                openLine.set(openLine() === line.n ? null : line.n);
              }}
            >
              <span class="ov-line-n">{line.n}</span>
              <code class="ov-line-code">{line.code}</code>
              {notes()[line.n] && (
                <ChatCircleIcon size={14} weight="fill" class="ov-line-note" />
              )}
            </button>
          </li>
        ))}
      </ol>
      {openLine() !== null && (
        <div
          ref={(el) => {
            bubbleEl = el;
          }}
          class="ov-bubble"
          role="dialog"
          aria-label={`Comment on line ${openLine()}`}
        >
          <textarea
            class="b-input ov-bubble-input"
            rows={2}
            placeholder="Leave a comment"
            aria-label="Comment"
            value={draft()}
            onchange={(event) => draft.set(event.currentTarget.value)}
            onkeydown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                post();
              }
            }}
          />
          <div class="ov-bubble-actions">
            <button
              type="button"
              class="b-btn"
              data-variant="ghost"
              onclick={() => openLine.set(null)}
            >
              Discard
            </button>
            <button
              type="button"
              class="b-btn"
              data-variant="primary"
              onclick={post}
            >
              Comment
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* 19. Popover holding a Command list: an assignee picker */

const assignees = [
  { id: "amara", name: "Amara Diallo", initials: "AD" },
  { id: "kenji", name: "Kenji Sato", initials: "KS" },
  { id: "elif", name: "Elif Kaya", initials: "EK" },
  { id: "owen", name: "Owen Price", initials: "OP" },
  { id: "yusuf", name: "Yusuf Demir", initials: "YD" },
];

function Assignee() {
  const open = atom(false);
  const who = atom<string | null>("kenji");
  const person = assignees.find((a) => a.id === who());
  return (
    <div class="ov-issue">
      <p class="ov-issue-id">
        <span class="ov-issue-prio" aria-hidden />
        ENG-482 · Urgent
      </p>
      <p class="ov-issue-title">Webhook retries drop payloads</p>
      <Popover open={open()} onOpenChange={(value) => open.set(value)}>
        <PopoverTrigger
          class="ov-assignee"
          aria-label={`Assignee: ${person?.name ?? "nobody"}`}
        >
          {person ? (
            <Avatar initials={person.initials} size="sm" />
          ) : (
            <span class="ov-avatar ov-avatar-empty" data-size="sm" />
          )}
          {person?.name ?? "Unassigned"}
          <CaretDownIcon size={14} weight="bold" aria-hidden />
        </PopoverTrigger>
        <PopoverContent
          class="b-pop ov-assign-pop"
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          aria-label="Assign"
        >
          <Command
            class="ov-assign"
            defaultValue={who() ?? "none"}
            onAction={(value) => {
              who.set(value === "none" ? null : value);
              open.set(false);
            }}
          >
            <CommandInput
              aria-label="Assign to"
              placeholder="Assign to…"
              class="ov-assign-input"
            />
            <CommandEmpty class="ov-cmd-empty">
              No teammate by that name
            </CommandEmpty>
            <CommandList class="ov-assign-list">
              <CommandItem
                value="none"
                label="No assignee"
                class="b-item ov-assign-item"
              >
                <span
                  class="ov-avatar ov-avatar-empty"
                  data-size="sm"
                  aria-hidden
                />
                No assignee
              </CommandItem>
              {assignees.map((a) => (
                <CommandItem
                  key={a.id}
                  value={a.id}
                  label={a.name}
                  class="b-item ov-assign-item"
                >
                  <Avatar initials={a.initials} size="sm" />
                  {a.name}
                  {a.id === who() && (
                    <CheckIcon
                      size={14}
                      weight="bold"
                      class="ov-assign-check"
                      aria-label="Current"
                    />
                  )}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

export const tiles: Tile[] = [
  {
    id: "overlays-palette",
    title: "Jump anywhere.",
    blurb: "Search commands, then drill into pages.",
    size: "large",
    Demo: Palette,
  },
  {
    id: "overlays-invite",
    title: "Bring people in.",
    blurb: "A dialog that waits while it sends.",
    tone: "paper",
    Demo: Invite,
  },
  {
    id: "overlays-delete",
    title: "Think twice.",
    blurb: "Confirm before anything gets deleted.",
    Demo: DeleteProject,
  },
  {
    id: "overlays-tokens",
    title: "Ask, then await.",
    blurb: "One confirm call answers every row.",
    tone: "paper",
    Demo: Tokens,
  },
  {
    id: "overlays-region",
    title: "Open from code.",
    blurb: "Await the region someone picks.",
    tone: "sky",
    Demo: Region,
  },
  {
    id: "overlays-build-log",
    title: "Pull up the log.",
    blurb: "Drag the sheet between two heights.",
    tone: "ink",
    Demo: BuildLog,
  },
  {
    id: "overlays-schedule",
    title: "Pick a time.",
    blurb: "A small form that points at its button.",
    Demo: Schedule,
  },
  {
    id: "overlays-review",
    title: "Review by keyboard.",
    blurb: "Tooltips teach the keys that work.",
    tone: "blueprint",
    Demo: DiffToolbar,
  },
  {
    id: "overlays-quick-keys",
    title: "Keys for your machine.",
    blurb: "⌘ on a Mac, Ctrl everywhere else.",
    tone: "signal",
    Demo: QuickKeys,
  },
  {
    id: "overlays-mention",
    title: "Know who’s who.",
    blurb: "Pause on a mention to meet them.",
    Demo: Mention,
  },
  {
    id: "overlays-deploys",
    title: "Every row, its actions.",
    blurb: "Menus with submenus, named by tooltips.",
    size: "wide",
    Demo: Deploys,
  },
  {
    id: "overlays-file-tree",
    title: "Right-click works.",
    blurb: "A context menu that knows the file.",
    tone: "paper",
    Demo: FileTree,
  },
  {
    id: "overlays-branch",
    title: "Menu, then dialog.",
    blurb: "Rename opens a dialog from the menu.",
    tone: "sage",
    Demo: BranchRename,
  },
  {
    id: "overlays-menubar",
    title: "A real menu bar.",
    blurb: "Arrow across menus, toggle the view.",
    size: "wide",
    tone: "paper",
    Demo: Editor,
  },
  {
    id: "overlays-sidebar",
    title: "Navigate the workspace.",
    blurb: "Sections open panels beside the sidebar.",
    size: "tall",
    Demo: Sidebar,
  },
  {
    id: "overlays-inbox",
    title: "Undo anything.",
    blurb: "Archived notices stack up with Undo.",
    tone: "butter",
    Demo: Inbox,
  },
  {
    id: "overlays-presence",
    title: "Roll your own.",
    blurb: "A status popup from core popup parts.",
    Demo: Presence,
  },
  {
    id: "overlays-line-comments",
    title: "Pin it to a line.",
    blurb: "Placed and dismissed without a component.",
    tone: "paper",
    Demo: LineComments,
  },
  {
    id: "overlays-assignee",
    title: "Assign in a keystroke.",
    blurb: "Type a name, press Enter.",
    tone: "ink",
    Demo: Assignee,
  },
];
