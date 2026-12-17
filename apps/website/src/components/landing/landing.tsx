import { Input } from "@ilha/ui-sdk/input";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@ilha/ui-sdk/segmented-control";
import { button } from "coatx/button";
import { field, fieldError, fieldLabel } from "coatx/field";
import { input } from "coatx/input";
import {
  segmentedControl,
  segmentedControlItem,
} from "coatx/segmented-control";
import { atom } from "ilha";

import { DEFAULT_PROJECT_NAME } from "../../lib/landing-const";
import { starterPrompt } from "../../lib/prompts";

const copyButton = button();

type TemplateName = "app" | "website" | "existing";

const PROJECT_NAME_PATTERN = /^[a-z0-9][a-z0-9._-]{0,213}$/u;

const isTemplateName = (value: string | null): value is TemplateName =>
  value === "app" || value === "website" || value === "existing";

const templateOptions = [
  { value: "app", label: "Void app" },
  { value: "website", label: "Astro site" },
  { value: "existing", label: "Existing project" },
] as const;

export const ProjectCreatorForm = () => {
  const name = atom(DEFAULT_PROJECT_NAME);
  const template = atom<TemplateName>("app");

  const projectName = () => name().trim();
  const isNewProject = () => template() !== "existing";

  const validName = () =>
    !isNewProject() || PROJECT_NAME_PATTERN.test(projectName());

  const nameError = () => {
    if (!projectName()) {
      return "Enter a project name.";
    }

    return "Use lowercase letters, numbers, dots, hyphens, or underscores, starting with a letter or number (max 214 characters).";
  };

  const prompt = () => {
    if (!validName()) {
      return "";
    }

    return template() === "existing"
      ? starterPrompt("existing")
      : starterPrompt(template(), projectName());
  };

  const cliCommand = () => {
    if (!validName()) {
      return "";
    }

    return template() === "existing"
      ? "npm install ilha effect"
      : `npm create vice ./${projectName()} -- --template ${template()}`;
  };

  const isValid = validName();
  const promptText = isValid ? prompt() : "";
  const cli = isValid ? cliCommand() : "";

  return (
    <div class="home-creator">
      <SegmentedControl
        aria-label="Project type"
        class={segmentedControl({ fullWidth: true })}
        value={template()}
        onValueChange={(next) => {
          if (isTemplateName(next)) {
            template.set(next);
          }
        }}
      >
        {templateOptions.map((option) => (
          <SegmentedControlItem
            key={option.value}
            value={option.value}
            class={(state) =>
              `${segmentedControlItem({ checked: state.checked })} home-creator-option`
            }
          >
            {option.label}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>

      {isNewProject() && (
        <div class={field()}>
          <label class={fieldLabel()} for="project-name">
            Project name
          </label>
          <Input
            id="project-name"
            name="name"
            class={input({ invalid: !isValid })}
            placeholder={DEFAULT_PROJECT_NAME}
            value={name()}
            aria-invalid={isValid ? "false" : "true"}
            aria-describedby={isValid ? undefined : "project-name-error"}
            onValueChange={(value) => name.set(value)}
          />
          {!isValid && (
            <p class={fieldError()} id="project-name-error" role="alert">
              {nameError()}
            </p>
          )}
        </div>
      )}

      {isValid ? (
        <div class="home-creator-prompt">
          <button
            type="button"
            class={`${copyButton} home-creator-copy`}
            data-copy-command
            data-copy-source="home-creator-prompt"
          >
            <img src="/copy.svg" alt="" />
            <span>Copy prompt</span>
            <span
              class="home-creator-feedback"
              data-copy-feedback
              aria-live="polite"
              aria-atomic="true"
            ></span>
          </button>
          <details class="home-prompt-details">
            <summary>View prompt</summary>
            <p
              class="home-creator-prompt-text"
              id="home-creator-prompt"
              data-copy-label
            >
              {promptText}
            </p>
          </details>
          <button
            type="button"
            class="home-creator-cli"
            data-copy-command
            aria-label="Copy command"
          >
            <code data-copy-label>{cli}</code>
            <img src="/copy.svg" alt="" />
            <span
              class="home-creator-feedback"
              data-copy-feedback
              aria-live="polite"
              aria-atomic="true"
            ></span>
          </button>
        </div>
      ) : (
        <p class="home-creator-empty">
          The prompt appears once the project name is valid.
        </p>
      )}
    </div>
  );
};
