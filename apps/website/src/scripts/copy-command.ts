const FEEDBACK_DURATION = 2000;

interface CopyState {
  timeout: ReturnType<typeof setTimeout> | undefined;
  version: number;
}

const states = new WeakMap<HTMLButtonElement, CopyState>();
const boundRoots = new WeakSet<ParentNode>();

const feedbackElement = (
  button: HTMLButtonElement,
  create: boolean
): HTMLElement | null => {
  const existing = button.querySelector<HTMLElement>("[data-copy-feedback]");

  if (existing || !create) {
    return existing;
  }

  const feedback = document.createElement("span");
  feedback.dataset.copyFeedback = "";
  feedback.setAttribute("aria-live", "polite");
  feedback.setAttribute("aria-atomic", "true");
  button.append(feedback);

  return feedback;
};

const copyCommand = async (button: HTMLButtonElement): Promise<void> => {
  const state = states.get(button) ?? {
    timeout: undefined,
    version: 0,
  };

  states.set(button, state);

  state.version += 1;
  const { version } = state;

  if (state.timeout !== undefined) {
    clearTimeout(state.timeout);
    state.timeout = undefined;
  }

  const currentFeedback = feedbackElement(button, false);

  if (currentFeedback) {
    currentFeedback.textContent = "";
  }

  const label = button.dataset.copySource
    ? document.querySelector(`#${CSS.escape(button.dataset.copySource)}`)
    : button.querySelector("[data-copy-label]");

  const text = (button.dataset.copyValue ?? label?.textContent ?? "").trim();

  if (!text) {
    return;
  }

  let message = "Copied!";

  try {
    await navigator.clipboard.writeText(text);
  } catch {
    message = "Select and copy";

    if (label && state.version === version) {
      let details = label.closest("details");

      while (details) {
        details.open = true;
        details = details.parentElement?.closest("details") ?? null;
      }

      window.getSelection()?.selectAllChildren(label);
    }
  }

  if (state.version !== version) {
    return;
  }

  const feedback = currentFeedback ?? feedbackElement(button, true);

  if (!feedback) {
    return;
  }

  feedback.textContent = message;
  state.timeout = setTimeout(() => {
    state.timeout = undefined;

    if (state.version === version) {
      feedback.textContent = "";
    }
  }, FEEDBACK_DURATION);
};

const bindCopyCommandButtons = (root: ParentNode = document): void => {
  if (boundRoots.has(root)) {
    return;
  }

  boundRoots.add(root);

  root.addEventListener("click", (event) => {
    const { target } = event;

    if (!(target instanceof Element)) {
      return;
    }

    const button = target.closest<HTMLButtonElement>("[data-copy-command]");

    if (!button || !root.contains(button)) {
      return;
    }

    void copyCommand(button);
  });
};

export { bindCopyCommandButtons };
