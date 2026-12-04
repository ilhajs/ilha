// Ported from vercel-labs/ui apps/docs/app/sink/sink.tsx (Apache-2.0). React -> Ilha; behavior and styling unchanged.
import { atom, watch } from "ilha";

import { Filter } from "./filter";
import { groupOf, tiles } from "./registry";
import { Tile } from "./tile";
import type { TaggedTile } from "./types";

type Mode = "any" | "all";

const listParam = (params: URLSearchParams, key: string) =>
  params.get(key)?.split(",").filter(Boolean) ?? [];

export function SinkPage() {
  const only = atom<string[]>([]);
  const selected = atom<string[]>([]);
  const mode = atom<Mode>("any");
  const ready = atom(false);

  // `?only=forms` or `?only=forms-plan-picker,motion-dock` shows a file's tiles
  // or single tiles alone. The page is static, so the URL is read after hydration.
  watch.once(() => {
    const params = new URLSearchParams(location.search);
    only.set(listParam(params, "only"));
    selected.set(listParam(params, "uses"));
    mode.set(params.get("mode") === "all" ? "all" : "any");
    ready.set(true);
  });

  const syncUrl = () => {
    if (!ready()) {
      return;
    }

    const next = new URLSearchParams(location.search);
    const current = selected();

    if (current.length) {
      next.set("uses", current.join(","));
    } else {
      next.delete("uses");
    }

    if (mode() === "all") {
      next.set("mode", "all");
    } else {
      next.delete("mode");
    }

    const search = next.toString();
    history.replaceState(
      history.state,
      "",
      search ? `?${search}` : location.pathname
    );
  };

  watch(selected, () => {
    syncUrl();

    return;
  });
  watch(mode, () => {
    syncUrl();

    return;
  });
  watch(ready, () => {
    syncUrl();

    return;
  });

  const onlyNames = only();

  const pool = onlyNames.length
    ? tiles.filter(
        (tile) =>
          onlyNames.includes(tile.id) ||
          onlyNames.includes(groupOf.get(tile.id) ?? "")
      )
    : tiles;

  const current = selected();
  const currentMode = mode();
  const chosen = new Set(current);

  const matches = (tile: TaggedTile) =>
    current.length
      ? currentMode === "all"
        ? current.every((name) => tile.uses.includes(name))
        : tile.uses.some((name) => chosen.has(name))
      : true;

  const shown = pool.filter(matches);

  const toggle = (name: string, pressed: boolean) =>
    selected.update((prev) =>
      pressed
        ? [...new Set([...prev, name])]
        : prev.filter((other) => other !== name)
    );

  return (
    <div class="sink">
      <h1 class="sr-only">ui-sdk sink</h1>
      <main class="bento">
        {pool.map((tile) => (
          <Tile
            key={tile.id}
            tile={tile}
            hidden={!matches(tile)}
            selected={chosen}
            onToggle={toggle}
          />
        ))}
        {!shown.length && (
          <p class="bento-empty">No tile uses all of those together.</p>
        )}
      </main>
      <Filter
        selected={current}
        onSelectedChange={(names) => selected.set(names)}
        mode={currentMode}
        onModeChange={(value) => mode.set(value)}
        shown={shown.length}
      />
    </div>
  );
}
