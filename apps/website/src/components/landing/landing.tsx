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

const copyButton = button({ variant: "outline" });

type TemplateName = "app" | "website";

type PackageManager = "npm" | "bun";

const PROJECT_NAME_PATTERN = /^[a-z0-9][a-z0-9._-]{0,213}$/u;

const isTemplateName = (value: string | null): value is TemplateName =>
  value === "app" || value === "website";

const isPackageManager = (value: string | null): value is PackageManager =>
  value === "npm" || value === "bun";

const templateOptions = [
  { value: "app", label: "App", description: "Void, Ilha, Effect, D1, PWA" },
  {
    value: "website",
    label: "Website",
    description: "Astro + @ilha/astro",
  },
] as const;

const packageManagerOptions = [
  { value: "npm", label: "npm" },
  { value: "bun", label: "Bun" },
] as const;

export const ProjectCreatorForm = () => {
  const name = atom(DEFAULT_PROJECT_NAME);
  const template = atom<TemplateName>("app");
  const packageManager = atom<PackageManager>("npm");

  const projectName = () => name().trim();
  const validName = () => PROJECT_NAME_PATTERN.test(projectName());

  const nameError = () => {
    if (!projectName()) {
      return "Enter a project name.";
    }

    return "Use lowercase letters, numbers, dots, hyphens, or underscores, starting with a letter or number (max 214 characters).";
  };

  const command = () => {
    if (!validName()) {
      return "";
    }

    const pm = packageManager();
    const separator = pm === "npm" ? " --" : "";

    // A bare directory such as "add" or "list" would select a VICE subcommand.
    return `${pm} create vice ./${projectName()}${separator} --template ${template()} --pm ${pm}`;
  };

  return (
    <div class="home-creator">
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

      <div class="home-creator-options">
        <div class={field()}>
          <span class={fieldLabel()} id="template-label">
            Template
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
                  segmentedControlItem({ checked: state.checked })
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

        <div class={field()}>
          <span class={fieldLabel()} id="package-manager-label">
            Package manager
          </span>
          <SegmentedControl
            aria-labelledby="package-manager-label"
            class={segmentedControl({ fullWidth: true })}
            value={packageManager()}
            onValueChange={(next) => {
              if (isPackageManager(next)) {
                packageManager.set(next);
              }
            }}
          >
            {packageManagerOptions.map((option) => (
              <SegmentedControlItem
                key={option.value}
                value={option.value}
                class={(state) =>
                  segmentedControlItem({ checked: state.checked })
                }
              >
                {option.label}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </div>
      </div>

      {validName() ? (
        <button
          type="button"
          class={`${copyButton} home-creator-copy`}
          data-copy-command
          data-copy-value={command()}
        >
          <img src="/copy.svg" alt="" />
          <code data-copy-label>{command()}</code>
          <span
            class="home-creator-feedback"
            data-copy-feedback
            aria-live="polite"
            aria-atomic="true"
          ></span>
        </button>
      ) : (
        <p class="home-creator-empty">
          The command appears once the project name is valid.
        </p>
      )}

      <a
        class="home-creator-builder"
        href={VICE_BUILDER_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        Open the full builder <span aria-hidden="true">↗</span>
      </a>
    </div>
  );
};
