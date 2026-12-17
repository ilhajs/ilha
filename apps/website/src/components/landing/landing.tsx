import { Input } from "@ilha/ui-sdk/input";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@ilha/ui-sdk/segmented-control";
import { button } from "coatx/button";
import { field, fieldDescription, fieldError, fieldLabel } from "coatx/field";
import { input } from "coatx/input";
import {
  segmentedControl,
  segmentedControlItem,
} from "coatx/segmented-control";
import { atom } from "ilha";

import {
  DEFAULT_PROJECT_NAME,
  VICE_BUILDER_URL,
} from "../../lib/landing-const";
import { starterPrompt } from "../../lib/prompts";

const copyButton = button({ variant: "outline" });

type TemplateName = "app" | "website" | "existing";

const PROJECT_NAME_PATTERN = /^[a-z0-9][a-z0-9._-]{0,213}$/u;

const isTemplateName = (value: string | null): value is TemplateName =>
  value === "app" || value === "website" || value === "existing";

const templateOptions = [
  { value: "app", label: "App", description: "Void, Ilha, Effect, D1, PWA" },
  {
    value: "website",
    label: "Website",
    description: "Astro + @ilha/astro",
  },
  {
    value: "existing",
    label: "Existing project",
    description: "Add one island to a repository you already have",
  },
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

  return (
    <div class="home-creator">
      {isNewProject() && (
        <div class={field()}>
          <label class={fieldLabel()} for="project-name">
            Project name
          </label>
          <Input
            id="project-name"
            name="name"
            class={input({ invalid: !validName() })}
            placeholder={DEFAULT_PROJECT_NAME}
            value={name()}
            aria-invalid={validName() ? "false" : "true"}
            aria-describedby={
              validName()
                ? "project-name-description"
                : "project-name-description project-name-error"
            }
            onValueChange={(value) => name.set(value)}
          />
          <p class={fieldDescription()} id="project-name-description">
            Lowercase letters, numbers, dots, hyphens, or underscores.
          </p>
          {!validName() && (
            <p class={fieldError()} id="project-name-error" role="alert">
              {nameError()}
            </p>
          )}
        </div>
      )}

      <div class={field()}>
        <span class={fieldLabel()} id="template-label">
          Start from
        </span>
        <SegmentedControl
          aria-labelledby="template-label"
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
        <p class={fieldDescription()} aria-live="polite">
          {
            templateOptions.find((option) => option.value === template())
              ?.description
          }
        </p>
      </div>

      {validName() ? (
        <div class="home-creator-prompt">
          <div class="home-creator-prompt-head">
            <span class="home-creator-prompt-label">
              <span class="home-creator-prompt-mark" aria-hidden="true"></span>
              Agent prompt
            </span>
            <button
              type="button"
              class={`${copyButton} home-creator-copy`}
              data-copy-command
              data-copy-value={prompt()}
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
          </div>
          <p
            class="home-creator-prompt-text"
            id="home-creator-prompt"
            data-copy-label
          >
            {prompt()}
          </p>
          <button
            type="button"
            class="home-creator-cli"
            data-copy-command
            aria-label="Copy command"
          >
            <code data-copy-label>{cliCommand()}</code>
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

      <div class="home-creator-links">
        <a class="home-creator-link" href="/guide/getting-started/installation">
          Manual installation
        </a>
        <a
          class="home-creator-link"
          href={VICE_BUILDER_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open the full builder <span aria-hidden="true">↗</span>
        </a>
      </div>
    </div>
  );
};
