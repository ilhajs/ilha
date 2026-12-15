import { Input } from "@ilha/ui-sdk/input";
import { Switch, SwitchThumb } from "@ilha/ui-sdk/switch";
import { button } from "coatx/button";
import { field, fieldLabel } from "coatx/field";
import { input } from "coatx/input";
import { switchRoot, switchThumb } from "coatx/switch";
import { atom } from "ilha";

const copyButton = button({ variant: "outline" });

export const ProjectCreatorForm = () => {
  const name = atom("");
  const useBun = atom(false);

  const command = () => {
    const packageManager = useBun() ? "bunx" : "npx";
    const projectName = name().trim();

    return `${packageManager} giget@latest gh:ilhajs/ilha/templates/void${projectName ? ` ${projectName}` : ""}`;
  };

  return (
    <div class="flex flex-col gap-4">
      <div class={field()}>
        <label class={fieldLabel()} for="project-name">
          Project name
        </label>
        <Input
          id="project-name"
          name="name"
          class={input()}
          placeholder="my-app"
          value={name()}
          onValueChange={(value) => name.set(value)}
        />
      </div>
      <label class="flex cursor-pointer items-center gap-2 text-sm">
        <Switch
          checked={useBun()}
          onCheckedChange={(next) => useBun.set(next)}
          class={(state) => switchRoot({ checked: state.checked, size: "sm" })}
        >
          <SwitchThumb
            class={(state) =>
              switchThumb({ checked: state.checked, size: "sm" })
            }
          />
        </Switch>
        <span>Use Bun</span>
      </label>
      <button
        type="button"
        class={`${copyButton} w-full min-w-0 text-left`}
        style={{ height: "auto", whiteSpace: "normal" }}
        data-copy-command
      >
        <img src="/copy.svg" class="size-4 shrink-0" alt="" />
        <code
          class="min-w-0 flex-1 font-mono text-xs leading-relaxed font-normal break-all whitespace-pre-wrap"
          data-copy-label
        >
          {command()}
        </code>
        <span
          class="shrink-0 font-mono text-[0.7rem] font-medium whitespace-nowrap text-[var(--nb-success-foreground)] empty:hidden"
          data-copy-feedback
          aria-live="polite"
          aria-atomic="true"
        ></span>
      </button>
    </div>
  );
};
