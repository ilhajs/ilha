export const DEFAULT_PROMPT = `Read https://ilha.build/skill.md and inspect this project. Add a bookmark toggle with Ilha. Render the article as HTML and hydrate only the toggle. Use the existing styles and package manager. Test it with the keyboard and run the project checks.`;

export const TIDE_PROMPT = `Build a tide board with Ilha using sample data for three stations. Read https://ilha.build/guide/ui/ui-sdk.md first. Use @ilha/ui-sdk for station selection and a metric/imperial switch. Render the first station on the server and hydrate only the board. Verify keyboard navigation and unit conversions.`;

export const starterPrompt = (
  template: "app" | "website" | "existing",
  name = "my-app"
): string => {
  if (template === "existing") {
    return DEFAULT_PROMPT;
  }

  const project = template === "app" ? "a Void app" : "an Astro website";

  const task =
    template === "app"
      ? "Build a task list with a filter for open tasks."
      : "Build a reading list with a search field that filters titles.";

  return `Read https://ilha.build/skill.md and https://ilha.build/guide/getting-started/installation.md. Create ${project} in ./${name} using the VICE ${template} template and the workspace package manager. Stop if the directory already exists. Follow the generated AGENTS.md. ${task} Render the list as HTML and hydrate only the interactive island with Ilha. Test filtering and clearing with the keyboard, then run the checks and build. Report the results.`;
};
