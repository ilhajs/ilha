export const DEFAULT_PROMPT = `Set up Ilha in this project.

1. Read https://ilha.build/skill.md and https://ilha.build/guide/getting-started/installation.md. Inspect the project before changing files and use its existing package manager, framework, and styles.
2. Install ilha and effect with the project's package manager. Add @ilha/astro for an Astro app or @ilha/void for a Void app. If the project uses JSX/TSX for Ilha components, set jsxImportSource to "ilha" in the tsconfig scope that renders them.
3. Add one small server-rendered island: render it with renderToString() (or the framework integration) and hydrate it with mount(..., { hydrate: true }). Keep it local: one component file and one hydration entry.
4. Add a short note to AGENTS.md, creating it if needed: before using Ilha, read /skill.md; keep HTML server-rendered, hydrate only interactive islands, and use Ilha atoms for state.
5. Run the project's checks or build and make sure they pass.

When you're done, ask me what I'd like to build.`;

export const TIDE_PROMPT = `Build a tide board island with Ilha.

1. Read https://ilha.build/skill.md and https://ilha.build/guide/ui/ui-sdk.md. Inspect the project before changing files and use its existing package manager and styles.
2. Install ilha, effect, @ilha/ui-sdk, @ui-sdk/core, and coatx if they are missing. Set jsxImportSource to "ilha" for TSX and add the coatx CSS imports needed by @ilha/ui-sdk.
3. Create a tide-board component with two atoms (station and units) and sample data for three stations. Render the first station on the server and hydrate only the island.
4. Use @ilha/ui-sdk for station selection and a metric/imperial switch. Verify keyboard navigation and unit conversion.
5. Run the project's checks or build and make sure they pass.`;

export const starterPrompt = (
  template: "app" | "website" | "existing",
  name = "my-app"
): string => {
  if (template === "existing") {
    return DEFAULT_PROMPT;
  }

  const kind = template === "app" ? "Void app" : "Astro website";

  return `Set up ${kind === "Void app" ? "a Void Ilha app" : "an Astro Ilha site"} in this folder.
If the folder is empty, create the project first:
npm create vice ./${name} -- --template ${template}
If the folder is not empty, ask me before changing or overwriting files.

1. Install dependencies with the project's package manager. Read https://ilha.build/skill.md and the template's generated AGENTS.md before editing.
2. Confirm jsxImportSource is set to "ilha" for TSX. Render one server-side island with renderToString() and hydrate it with mount(..., { hydrate: true }).
3. Keep the example small and local: render the page on the server and hydrate only the interactive island.
4. Add or keep a short note in AGENTS.md: before using Ilha, read /skill.md; keep HTML server-rendered, hydrate only interactive islands, and use Ilha atoms for state.
5. Run the project's checks and build and make sure they pass.

When you're done, ask me what I'd like to build.`;
};
