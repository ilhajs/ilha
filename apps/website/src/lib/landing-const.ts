export const URLS = {
  DISCORD: "https://discord.gg/WnVTMCTz74",
  GITHUB: "https://github.com/ilhajs/ilha",
  X_COM: "https://x.com/ilha_js",
} as const;

export const VICE_BUILDER_URL = "https://ryuzcorp.com/vice/new/";

export const DEFAULT_PROJECT_NAME = "my-app";

export const META_DESCRIPTION =
  "Render HTML on the server with Ilha and Effect. Send JavaScript only to interactive islands.";

export const PREVIEW_CODE = `import * as Atom from "effect/reactivity/Atom";
import { atom } from "ilha";

let nextId = 4;

export default function Tasks() {
  const tasks = atom([
    { id: 1, label: "Ship the landing page", done: true },
    { id: 2, label: "Write unit tests", done: false },
    { id: 3, label: "Update README", done: false },
  ]);

  const pending = atom(
    Atom.map(tasks.atom, (list) => list.filter((task) => !task.done).length),
  );

  const addItem = (event: SubmitEvent) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const label = String(new FormData(form).get("text") ?? "").trim();
    if (!label) return;
    tasks.update((current) => [...current, { id: nextId++, label, done: false }]);
    form.reset();
  };

  return (
    <div class="card bg-base-100 shadow">
      <div class="card-body gap-3 p-3">
        <h2 class="card-title text-base">
          My Tasks <span class="badge badge-primary">{pending}</span>
        </h2>
        <ul class="flex flex-col gap-1">
          {tasks().map((task) => (
            <li key={task.id} class="flex items-center justify-between gap-2">
              <label class="label cursor-pointer justify-start gap-2">
                <input
                  type="checkbox"
                  class="checkbox"
                  checked={task.done}
                  onchange={(event) => {
                    const done = event.currentTarget.checked;
                    tasks.update((current) =>
                      current.map((item) =>
                        item.id === task.id ? { ...item, done } : item,
                      ),
                    );
                  }}
                />
                <span>{task.label}</span>
              </label>
              <button
                type="button"
                class="btn btn-ghost btn-xs"
                onclick={() =>
                  tasks.update((current) => current.filter((item) => item.id !== task.id))
                }
              >
                {'\\u2715'}
              </button>
            </li>
          ))}
        </ul>
        <form onsubmit={addItem} class="flex gap-2">
          <input
            name="text"
            class="input input-bordered input-sm w-full"
            placeholder="New task..."
          />
          <button type="submit" class="btn btn-primary btn-sm">
            Add
          </button>
        </form>
      </div>
    </div>
  );
}
`;
