import {
  config,
  formDataToObject,
  isUrlMethodPair,
  mergeDataIntoQueryString,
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
import { deepClone, deepEqual } from "./utils";
import type { WalkRecord, WalkValue } from "./utils";

const RECENT_SUCCESS_MS = 2000;

type ErrorMap = Record<string, ErrorValue>;

/** setData input: a patch object, an updater, or a dotted key. */
export type SetDataInput<TForm> =
  | Partial<TForm>
  | ((previous: TForm) => TForm)
  | FormDataKeys<TForm>;

/** setData overloads: object, updater, or key/value pair. */
export type SetDataAction<TForm> = (
  input: SetDataInput<TForm>,
  value?: FormDataValues<TForm, FormDataKeys<TForm>> | WalkValue
) => void;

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
  readonly setDefaults: (
    fields?: Partial<TForm> | FormDataKeys<TForm>,
    value?: WalkValue
  ) => void;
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

interface CancelToken {
  cancel: () => void;
}

const isUpdater = <TForm>(
  value: SetDataInput<TForm>
): value is (previous: TForm) => TForm =>
  value instanceof Object && "call" in value;

const isThunk = <T>(value: T | (() => T)): value is () => T =>
  value instanceof Object && "call" in value;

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
  const { data: dataOption, rememberKey } = UseFormUtils.parseUseFormArguments(
    ...args
  );

  const initial = deepClone(isThunk(dataOption) ? dataOption() : dataOption);

  const onClient = globalThis.window !== undefined;
  const dataKey = rememberKey === null ? null : `${rememberKey}:data`;
  const errorsKey = rememberKey === null ? null : `${rememberKey}:errors`;

  const data = atom<TForm>(
    onClient && dataKey !== null
      ? (restoreForm<TForm>(dataKey) ?? initial)
      : initial
  );

  const defaults = atom<TForm>(deepClone(initial));

  const errors = atom<ErrorMap>(
    onClient && errorsKey !== null
      ? (restoreForm<ErrorMap>(errorsKey) ?? {})
      : {}
  );

  const processing = atom(false);
  const progress = atom<Progress | null>(null);
  const wasSuccessful = atom(false);
  const recentlySuccessful = atom(false);

  const transformHolder = atom.lazy<{
    current: UseFormTransformCallback<TForm>;
  }>(() => ({ current: (formData) => formData }), { snapshot: false });

  const cancelHolder = atom.lazy<{ current: CancelToken | null }>(
    () => ({ current: null }),
    {
      snapshot: false,
    }
  );

  const timer = atom.lazy<{ current?: ReturnType<typeof setTimeout> }>(
    () => ({}),
    {
      snapshot: false,
    }
  );

  watch.once(() => () => {
    clearTimeout(timer().current);
  });

  const persist = (): void => {
    if (onClient && dataKey !== null && errorsKey !== null) {
      router.remember(data(), dataKey);
      router.remember(errors(), errorsKey);
    }
  };

  const setData: SetDataAction<TForm> = (input, value) => {
    if (isUpdater(input)) {
      data.update((current) => input(current));
    } else if (input instanceof Object) {
      data.update((current) => ({ ...current, ...input }));
    } else {
      const path = input.split(".");

      data.update((current) => {
        const next = deepClone(current);

        // SAFETY: form data is a JSON-ish record at every level.
        let target = next as WalkRecord;

        for (let index = 0; index < path.length - 1; index += 1) {
          const part = path[index];

          if (!(target[part] instanceof Object)) {
            target[part] = {};
          }

          // SAFETY: non-object children are replaced with a record just above.
          target = target[part] as WalkRecord;
        }

        const last = path.at(-1);

        if (last !== undefined) {
          // SAFETY: field values share the form data value shape.
          target[last] = value as WalkValue;
        }

        return next;
      });
    }

    persist();
  };

  const setDefaults: InertiaForm<TForm>["setDefaults"] = (fields, value) => {
    if (fields === undefined) {
      defaults.set(deepClone(data()));

      return;
    }

    if (fields instanceof Object) {
      defaults.update((current) => ({ ...current, ...fields }));

      return;
    }

    // SAFETY: only the named field changes; the rest keeps the TForm shape.
    defaults.update((current) => ({ ...current, [fields]: value }) as TForm);
  };

  const setError: InertiaForm<TForm>["setError"] = (fieldOrErrors, value) => {
    if (fieldOrErrors instanceof Object) {
      errors.set({ ...fieldOrErrors });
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
      // SAFETY: form data is a record of fields.
      const base = defaults() as WalkRecord;

      data.update((current) => {
        // SAFETY: resetting named fields keeps the TForm shape.
        const next = { ...current } as WalkRecord;

        for (const field of fields) {
          next[field] = deepClone(base[field]);
        }

        // SAFETY: only the named fields change; the shape is still TForm.
        return next as TForm;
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
      null
    );

    // SAFETY: the transform maps form data onto the request payload.
    const payload = transformHolder().current(
      deepClone(data())
    ) as RequestPayload;

    batch(() => {
      clearTimeout(timer().current);
      errors.set({});
      processing.set(true);
      progress.set(null);
      wasSuccessful.set(false);
      recentlySuccessful.set(false);
    });

    persist();

    const request: VisitOptions = {
      ...options,
      onCancelToken: (token) => {
        cancelHolder().current = token;

        return options.onCancelToken?.(token);
      },
      onError: (visitErrors) => {
        // SAFETY: validation responses carry the page's field errors.
        errors.set({ ...(visitErrors as ErrorMap) });
        persist();

        return options.onError?.(visitErrors);
      },
      onFinish: (visit) => {
        processing.set(false);
        cancelHolder().current = null;

        return options.onFinish?.(visit);
      },
      onProgress: (event) => {
        progress.set(event ?? null);

        return options.onProgress?.(event);
      },
      onStart: (visit) => {
        processing.set(true);

        return options.onStart?.(visit);
      },
      onSuccess: (page) => {
        batch(() => {
          wasSuccessful.set(true);
          recentlySuccessful.set(true);
          defaults.set(deepClone(data()));
        });

        timer().current = setTimeout(
          markRequestOld,
          config.get("form.recentlySuccessfulDuration") ?? RECENT_SUCCESS_MS
        );

        return options.onSuccess?.(page);
      },
    };

    if (method === "delete") {
      router.delete(url, request);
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
      cancelHolder().current?.cancel();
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
      // SAFETY: form data and defaults share the TForm shape.
      return !deepEqual(data() as WalkValue, defaults() as WalkValue);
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

  const state = atom<State>(
    onClient && key !== undefined
      ? (restoreForm<State>(key) ?? initial)
      : initial
  );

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

/** Loose field bag for uncontrolled `Form` slot props. */
export type InertiaFormFieldBag = Record<string, never>;

export interface InertiaFormProps {
  readonly action?: string | UrlMethodPair;
  readonly method?: Method | Uppercase<Method>;
  readonly headers?: Record<string, string>;
  readonly queryStringArrayFormat?: VisitOptions["queryStringArrayFormat"];
  readonly errorBag?: string | null;
  readonly showProgress?: boolean;
  readonly transform?: (data: InertiaFormFields) => InertiaFormFields;
  readonly options?: UseFormSubmitOptions;
  readonly children: View | ((form: InertiaForm<InertiaFormFieldBag>) => View);
}

type NativeFormProps = Omit<
  JSX.IntrinsicElements["form"],
  keyof InertiaFormProps | "onsubmit"
>;

/**
 * Uncontrolled form with its own state. Gathers `FormData` on submit and
 * sends it through the Inertia router. Pass a function as children to read
 * the form state (errors, processing) while rendering.
 */
export const Form = ({
  action,
  children,
  errorBag,
  headers,
  method = "post",
  options = {},
  queryStringArrayFormat,
  showProgress = true,
  transform,
  ...attributes
}: InertiaFormProps & NativeFormProps): View => {
  // SAFETY: the uncontrolled form holds the same field shape it submits.
  const fields = useForm({}) as InertiaForm<InertiaFormFieldBag>;

  return h(
    "form",
    {
      ...attributes,
      "aria-busy": String(fields.processing),
      onsubmit: (event: SubmitEvent): void => {
        event.preventDefault();

        // SAFETY: submit events fire on the form element.
        const target = event.currentTarget as HTMLFormElement | null;

        // SAFETY: the form only carries text and file fields.
        const submitted = (
          target ? formDataToObject(new FormData(target)) : {}
        ) as Record<string, FormDataConvertible>;

        const pair =
          action !== undefined && isUrlMethodPair(action) ? action : null;

        // SAFETY: method names are HTTP verbs; lowercasing normalizes the accepted uppercase form.
        const verb = (pair ? pair.method : method).toLowerCase() as Method;
        // SAFETY: a non-pair action is a URL string.
        const plainAction = action as string | undefined;

        const destination = pair
          ? pair.url
          : (plainAction ?? window.location.pathname);

        const [url, payload] = mergeDataIntoQueryString(
          verb,
          destination,
          submitted,
          queryStringArrayFormat
        );

        fields.transform(() => (transform ? transform(payload) : payload));
        fields.submit(verb, url, {
          errorBag: errorBag ?? undefined,
          headers,
          queryStringArrayFormat,
          showProgress,
          ...options,
        });
      },
    },
    runSlot<InertiaForm<InertiaFormFieldBag>>(children, fields)
  );
};
