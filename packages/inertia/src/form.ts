import {
  config,
  formDataToObject,
  isUrlMethodPair,
  mergeDataIntoQueryString,
  observeFormChanges,
  resetFormFields,
  router,
  UseFormUtils,
} from "@inertiajs/core";
import type {
  ErrorValue,
  FormDataConvertible,
  FormDataErrors,
  FormDataKeys,
  FormDataType,
  FormDataValues,
  Method,
  Progress,
  RequestPayload,
  UrlMethodPair,
  UseFormArguments,
  UseFormSubmitArguments,
  UseFormSubmitOptions,
  UseFormTransformCallback,
  VisitOptions,
} from "@inertiajs/core";
import { atom, batch, h, watch } from "ilha";
import type { View } from "ilha";
import type { JSX } from "ilha/jsx-runtime";

import { runSlot } from "./extras";
import {
  browserRef,
  deepClone,
  deepEqual,
  readPath,
  removePaths,
  writePath,
} from "./utils";
import type { WalkRecord, WalkValue } from "./utils";

const RECENT_SUCCESS_MS = 2000;

type ErrorMap = Record<string, ErrorValue>;

/** Set fields of a form: a patch, an updater, or one field by its dotted path. */
export interface SetDataAction<TForm> {
  (input: Partial<TForm> | ((previous: TForm) => TForm)): void;
  <Key extends FormDataKeys<TForm>>(
    field: Key,
    value: FormDataValues<TForm, Key>
  ): void;
}

/** Set what `reset()` goes back to: the current data, a patch, or one field. */
export interface SetDefaultsAction<TForm> {
  (patch?: Partial<TForm>): void;
  <Key extends FormDataKeys<TForm>>(
    field: Key,
    value: FormDataValues<TForm, Key>
  ): void;
}

/** Form state a `useForm()` result exposes. Reads subscribe the component. */
export interface InertiaForm<TForm extends object> {
  readonly data: TForm;
  readonly isDirty: boolean;
  readonly errors: FormDataErrors<TForm>;
  readonly hasErrors: boolean;
  readonly processing: boolean;
  readonly progress: Progress | null;
  readonly wasSuccessful: boolean;
  readonly recentlySuccessful: boolean;
  readonly setData: SetDataAction<TForm>;
  readonly transform: (next: UseFormTransformCallback<TForm>) => void;
  readonly setDefaults: SetDefaultsAction<TForm>;
  readonly reset: (...fields: FormDataKeys<TForm>[]) => void;
  readonly clearErrors: (...fields: string[]) => void;
  readonly resetAndClearErrors: (...fields: FormDataKeys<TForm>[]) => void;
  readonly setError: (
    fieldOrErrors: FormDataKeys<TForm> | FormDataErrors<TForm>,
    value?: ErrorValue
  ) => void;
  readonly submit: (...args: UseFormSubmitArguments) => void;
  readonly get: (url: string, options?: UseFormSubmitOptions) => void;
  readonly post: (url: string, options?: UseFormSubmitOptions) => void;
  readonly put: (url: string, options?: UseFormSubmitOptions) => void;
  readonly patch: (url: string, options?: UseFormSubmitOptions) => void;
  readonly delete: (url: string, options?: UseFormSubmitOptions) => void;
  readonly cancel: () => void;
}

interface Submission {
  cancel: () => void;
}

const isUpdater = <TForm>(
  input: Partial<TForm> | ((previous: TForm) => TForm) | string
): input is (previous: TForm) => TForm => typeof input === "function";

const isThunk = <T>(value: T | (() => T)): value is () => T =>
  typeof value === "function";

interface OwnState {
  /** An `async` submit leaves the ones before it running. */
  readonly pending: Set<Submission>;
  isMounted: boolean;
  hasNewDefaults: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

const noop = (): void => undefined;

// SAFETY: remembered values were stored by this form under the same key.
const restoreForm = <T>(key: string): T | undefined =>
  router.restore(key) as T | undefined;

/**
 * Form state bound to the Inertia router. A successful submit updates page
 * props without a full reload; validation errors land in `errors`.
 */
export const useForm = <TForm extends FormDataType<TForm>>(
  ...args: UseFormArguments<TForm>
): InertiaForm<TForm> => {
  const {
    data: dataOption,
    precognitionEndpoint: endpoint,
    rememberKey,
  } = UseFormUtils.parseUseFormArguments(...args);

  const onClient = globalThis.window !== undefined;
  const dataKey = rememberKey === null ? null : `${rememberKey}:data`;
  const errorsKey = rememberKey === null ? null : `${rememberKey}:errors`;

  const initial = atom.lazy(
    () => ({
      data: deepClone(isThunk(dataOption) ? dataOption() : dataOption),
    }),
    { snapshot: false }
  );

  const data = atom.lazy<TForm>(
    () =>
      (onClient && dataKey !== null
        ? restoreForm<TForm>(dataKey)
        : undefined) ?? initial().data
  );

  const defaults = atom.lazy<TForm>(() => deepClone(initial().data));

  const errors = atom.lazy<ErrorMap>(
    () =>
      (onClient && errorsKey !== null
        ? restoreForm<ErrorMap>(errorsKey)
        : undefined) ?? {}
  );

  const processing = atom(false);
  const progress = atom<Progress | null>(null);
  const wasSuccessful = atom(false);
  const recentlySuccessful = atom(false);

  const transformHolder = atom.lazy<{
    current: UseFormTransformCallback<TForm>;
  }>(() => ({ current: (formData) => formData }), { snapshot: false });

  const own = atom.lazy(
    (): OwnState => ({
      hasNewDefaults: false,
      isMounted: true,
      pending: new Set(),
    }),
    { snapshot: false }
  );

  watch.once(() => () => {
    own().isMounted = false;
    clearTimeout(own().timer);
  });

  const persist = (): void => {
    if (onClient && dataKey !== null && errorsKey !== null) {
      router.remember(data(), dataKey);
      router.remember(errors(), errorsKey);
    }
  };

  /** A copy of `current` with a patch or one field put in. */
  const change = (
    current: TForm,
    input: Partial<TForm> | string,
    value: WalkValue
  ): TForm => {
    if (input instanceof Object) {
      return { ...current, ...input };
    }

    const next = deepClone(current);
    // SAFETY: form data is a record of fields.
    writePath(next as WalkRecord, input, value);

    return next;
  };

  // SAFETY: the overloads only pair a field with its own type of value.
  const setData = ((
    input: Partial<TForm> | ((previous: TForm) => TForm) | string,
    value?: WalkValue
  ): void => {
    data.update((current) =>
      isUpdater(input) ? input(current) : change(current, input, value)
    );
    persist();
  }) as SetDataAction<TForm>;

  // SAFETY: the overloads only pair a field with its own type of value.
  const setDefaults = ((
    input?: Partial<TForm> | string,
    value?: WalkValue
  ): void => {
    own().hasNewDefaults = true;
    defaults.update((current) =>
      input === undefined ? deepClone(data()) : change(current, input, value)
    );
  }) as SetDefaultsAction<TForm>;

  const setError: InertiaForm<TForm>["setError"] = (fieldOrErrors, value) => {
    if (fieldOrErrors instanceof Object) {
      errors.update((current) => ({ ...current, ...fieldOrErrors }));
    } else {
      // SAFETY: error values are strings unless the config overrides them.
      const message = value as ErrorValue;

      errors.update((current) => ({ ...current, [fieldOrErrors]: message }));
    }

    persist();
  };

  const clearErrors = (...fields: string[]): void => {
    if (fields.length === 0) {
      errors.set({});
    } else {
      errors.update((current) =>
        Object.fromEntries(
          Object.entries(current).filter(([field]) => !fields.includes(field))
        )
      );
    }

    persist();
  };

  const reset: InertiaForm<TForm>["reset"] = (...fields) => {
    if (fields.length === 0) {
      data.set(deepClone(defaults()));
    } else {
      data.update((current) => {
        const next = deepClone(current);
        const withoutDefault: string[] = [];

        for (const field of fields) {
          // SAFETY: form data is a record of fields.
          const found = readPath(defaults() as WalkRecord, field);

          if (found) {
            // SAFETY: form data is a record of fields.
            writePath(next as WalkRecord, field, deepClone(found.value));
          } else {
            withoutDefault.push(field);
          }
        }

        // SAFETY: form data is a record of fields.
        removePaths(next as WalkRecord, withoutDefault);

        return next;
      });
    }

    persist();
  };

  const markRequestOld = (): void => {
    recentlySuccessful.set(false);
  };

  const submit = (...submitArgs: UseFormSubmitArguments): void => {
    const { method, options, url } = UseFormUtils.parseSubmitArguments(
      submitArgs,
      endpoint
    );

    // SAFETY: the transform maps form data onto the request payload.
    const payload = transformHolder().current(
      deepClone(data())
    ) as RequestPayload;

    const submission: Submission = { cancel: noop };

    // The state changes only as the visit goes on: `onBefore` may reject it.
    const request: VisitOptions = {
      ...options,
      onBefore: (visit) => {
        const allowed = options.onBefore?.(visit);

        if (allowed !== false) {
          clearTimeout(own().timer);
          wasSuccessful.set(false);
          recentlySuccessful.set(false);
        }

        return allowed;
      },
      onCancelToken: (token) => {
        submission.cancel = token.cancel;

        return options.onCancelToken?.(token);
      },
      onError: (visitErrors) => {
        if (own().isMounted) {
          // SAFETY: validation responses carry the page's field errors.
          errors.set({ ...(visitErrors as ErrorMap) });
          persist();
        }

        return options.onError?.(visitErrors);
      },
      onFinish: (visit) => {
        own().pending.delete(submission);

        if (own().pending.size === 0) {
          processing.set(false);
          progress.set(null);
        }

        return options.onFinish?.(visit);
      },
      onProgress: (event) => {
        progress.set(event ?? null);

        return options.onProgress?.(event);
      },
      onStart: (visit) => {
        own().pending.add(submission);
        processing.set(true);

        return options.onStart?.(visit);
      },
      onSuccess: async (page) => {
        if (own().isMounted) {
          batch(() => {
            errors.set({});
            wasSuccessful.set(true);
            recentlySuccessful.set(true);
          });
          persist();
          clearTimeout(own().timer);
          own().timer = setTimeout(
            markRequestOld,
            config.get("form.recentlySuccessfulDuration") ?? RECENT_SUCCESS_MS
          );
        }

        own().hasNewDefaults = false;

        const result = await options.onSuccess?.(page);

        // The callback comes first, so that `reset()` in it clears the form.
        if (own().isMounted && !own().hasNewDefaults) {
          defaults.set(deepClone(data()));
        }

        return result;
      },
    };

    if (method === "delete") {
      router.delete(url, { ...request, data: payload });
    } else if (method === "get") {
      router.get(url, payload, request);
    } else if (method === "query") {
      router.query(url, payload, request);
    } else {
      router[method](url, payload, request);
    }
  };

  const form: InertiaForm<TForm> = {
    cancel: () => {
      for (const submission of own().pending) {
        submission.cancel();
      }
    },
    clearErrors,
    get data() {
      return data();
    },
    delete: (url: string, options: UseFormSubmitOptions = {}): void => {
      submit("delete", url, options);
    },
    get errors() {
      // SAFETY: error bags only carry the page's field errors.
      return errors() as FormDataErrors<TForm>;
    },
    get: (url: string, options: UseFormSubmitOptions = {}): void => {
      submit("get", url, options);
    },
    get hasErrors() {
      return Object.keys(errors()).length > 0;
    },
    get isDirty() {
      // SAFETY: form data is a record of fields.
      return !deepEqual(data() as WalkRecord, defaults() as WalkRecord);
    },
    patch: (url: string, options: UseFormSubmitOptions = {}): void => {
      submit("patch", url, options);
    },
    post: (url: string, options: UseFormSubmitOptions = {}): void => {
      submit("post", url, options);
    },
    get processing() {
      return processing();
    },
    get progress() {
      return progress();
    },
    put: (url: string, options: UseFormSubmitOptions = {}): void => {
      submit("put", url, options);
    },
    get recentlySuccessful() {
      return recentlySuccessful();
    },
    reset,
    resetAndClearErrors: (...fields) => {
      reset(...fields);
      clearErrors(...fields);
    },
    setData,
    setDefaults,
    setError,
    submit,
    transform: (next: UseFormTransformCallback<TForm>): void => {
      transformHolder().current = next;
    },
    get wasSuccessful() {
      return wasSuccessful();
    },
  };

  return form;
};

/** Remember state across reloads under `key`. */
export const useRemember = <State>(
  initial: State,
  key?: string
): [State, (value: State) => void] => {
  const onClient = globalThis.window !== undefined;

  const state = atom.lazy<State>(() => {
    const held =
      onClient && key !== undefined ? restoreForm<State>(key) : undefined;

    return held === undefined ? initial : held;
  });

  return [
    state(),
    (value: State): void => {
      state.set(value);

      if (onClient && key !== undefined) {
        router.remember(value, key);
      }
    },
  ];
};

/** Fields an uncontrolled `Form` collects. */
export type InertiaFormFields = Record<string, FormDataConvertible>;

/** What the children of a `Form` can read and do. */
export interface InertiaFormSlot extends Pick<
  InertiaForm<Record<string, never>>,
  | "cancel"
  | "clearErrors"
  | "hasErrors"
  | "processing"
  | "progress"
  | "recentlySuccessful"
  | "wasSuccessful"
> {
  readonly errors: Partial<Record<string, ErrorValue>>;
  /** Whether the inputs differ from what they first held. */
  readonly isDirty: boolean;
  readonly setError: (field: string, value: ErrorValue) => void;
  /** Put back what the inputs first held, all or those with these names. */
  readonly reset: (...names: string[]) => void;
  readonly resetAndClearErrors: (...names: string[]) => void;
  readonly submit: () => void;
}

export interface InertiaFormProps {
  /** Where to send the form. Default: the current URL. */
  readonly action?: string | UrlMethodPair;
  /** Default `get`, as in HTML. */
  readonly method?: Method | Uppercase<Method>;
  readonly headers?: Record<string, string>;
  readonly queryStringArrayFormat?: VisitOptions["queryStringArrayFormat"];
  readonly errorBag?: string | null;
  readonly showProgress?: boolean;
  /** Change what the inputs hold before it is sent. */
  readonly transform?: (data: InertiaFormFields) => InertiaFormFields;
  readonly options?: UseFormSubmitOptions;
  /** Reset the inputs, or those with these names, after a success. */
  readonly resetOnSuccess?: boolean | readonly string[];
  /** Reset the inputs, or those with these names, after errors. */
  readonly resetOnError?: boolean | readonly string[];
  /** Take what was sent as the new defaults after a success. */
  readonly setDefaultsOnSuccess?: boolean;
  readonly children: View | ((form: InertiaFormSlot) => View);
}

type NativeFormProps = Omit<
  JSX.IntrinsicElements["form"],
  keyof InertiaFormProps | "onsubmit" | "ref"
>;

/** The inputs of a `<form>` against what they first held. */
const watchFields = (onChange: (isDirty: boolean) => void) => {
  let form: HTMLFormElement | null = null;
  let defaults = new FormData();
  let stop = noop;

  const collect = (submitter: HTMLElement | null = null): InertiaFormFields =>
    form ? formDataToObject(new FormData(form, submitter)) : {};

  const compare = (): void => {
    onChange(!deepEqual(collect(), formDataToObject(defaults)));
  };

  // A form resets its inputs only after the event.
  const compareLater = (): void => {
    queueMicrotask(compare);
  };

  return {
    collect,
    // Every render calls this with null and the element again.
    ref: browserRef((element) => {
      if (!(element instanceof HTMLFormElement) || element === form) {
        return;
      }

      stop();
      form = element;
      defaults = new FormData(element);

      const stopObserving = observeFormChanges(element, compare);
      element.addEventListener("input", compare);
      element.addEventListener("change", compare);
      element.addEventListener("reset", compareLater);

      stop = () => {
        stopObserving();
        element.removeEventListener("input", compare);
        element.removeEventListener("change", compare);
        element.removeEventListener("reset", compareLater);
      };
    }),
    reset: (names: readonly string[]): void => {
      if (form) {
        resetFormFields(form, defaults, [...names]);
        compare();
      }
    },
    setDefaults: (next: FormData): void => {
      defaults = next;
      compare();
    },
    snapshot: (): FormData => (form ? new FormData(form) : new FormData()),
    stop: (): void => {
      stop();
    },
  };
};

/**
 * Uncontrolled form with its own state. Gathers `FormData` on submit and
 * sends it through the Inertia router. Pass a function as children to read
 * the form state (errors, processing) while rendering.
 *
 * Leave `value` off its inputs: ilha writes that back on every render. For a
 * form that starts filled in, use `useForm()`.
 */
export const Form = ({
  action = "",
  children,
  errorBag,
  headers,
  method = "get",
  options = {},
  queryStringArrayFormat,
  resetOnError = false,
  resetOnSuccess = false,
  setDefaultsOnSuccess = false,
  showProgress = true,
  transform,
  ...attributes
}: InertiaFormProps & NativeFormProps): View => {
  // SAFETY: the fields live in the inputs; this form only carries the state.
  const form = useForm({}) as InertiaForm<Record<string, never>>;
  const isDirty = atom(false);

  const fields = atom.lazy(
    () =>
      watchFields((next) => {
        isDirty.set(next);
      }),
    { snapshot: false }
  );

  watch.once(() => () => {
    fields().stop();
  });

  const { method: rawVerb, url: address } = isUrlMethodPair(action)
    ? action
    : { method, url: action };

  // SAFETY: method names are HTTP verbs; lowercasing normalizes the accepted uppercase form.
  const verb = rawVerb.toLowerCase() as Method;

  const reset = (...names: string[]): void => {
    fields().reset(names);
  };

  const resetWhen = (which: boolean | readonly string[]): void => {
    if (which === true) {
      reset();
    } else if (which !== false && which.length > 0) {
      reset(...which);
    }
  };

  const submit = (submitter: HTMLElement | null = null): void => {
    const collected = fields().collect(submitter);
    // The visitor may type on while the request runs.
    const sent = fields().snapshot();

    const [url, payload] = mergeDataIntoQueryString(
      verb,
      address === ""
        ? window.location.pathname + window.location.search
        : address,
      transform ? transform(collected) : collected,
      queryStringArrayFormat
    );

    form.transform(() => payload);
    form.submit(verb, url, {
      errorBag: errorBag ?? undefined,
      headers,
      queryStringArrayFormat,
      showProgress,
      ...options,
      onError: async (errors) => {
        await options.onError?.(errors);
        resetWhen(resetOnError);
      },
      onSuccess: async (page) => {
        const result = await options.onSuccess?.(page);
        resetWhen(resetOnSuccess);

        if (setDefaultsOnSuccess) {
          fields().setDefaults(sent);
        }

        return result;
      },
    });
  };

  const slot: InertiaFormSlot = {
    cancel: form.cancel,
    clearErrors: form.clearErrors,
    errors: form.errors,
    hasErrors: form.hasErrors,
    isDirty: isDirty(),
    processing: form.processing,
    progress: form.progress,
    recentlySuccessful: form.recentlySuccessful,
    reset,
    resetAndClearErrors: (...names) => {
      reset(...names);
      form.clearErrors(...names);
    },
    setError: (field, value) => {
      form.setError({ [field]: value });
    },
    submit: () => {
      submit();
    },
    wasSuccessful: form.wasSuccessful,
  };

  return h(
    "form",
    {
      ...attributes,
      // For a submit before the scripts run: never fields of a POST in the URL.
      action: address === "" ? undefined : address,
      "aria-busy": String(form.processing),
      method: verb === "get" ? "get" : "post",
      onsubmit: (event: SubmitEvent): void => {
        event.preventDefault();
        submit(event.submitter);
      },
      ref: fields().ref,
    },
    runSlot(children, slot)
  );
};
