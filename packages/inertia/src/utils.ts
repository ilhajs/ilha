import type { PageProps } from "@inertiajs/core";

/** JSON-ish record dotted page paths and form state can hold. */
export interface WalkRecord {
  [key: string]: WalkValue | undefined;
}

/** JSON-ish value dotted page paths and form state can hold. */
export type WalkValue =
  | string
  | number
  | boolean
  | bigint
  | null
  | undefined
  | Blob
  | Date
  | readonly WalkValue[]
  | WalkRecord;

type Held = WalkValue | undefined;

const isRecord = (value: Held): value is WalkRecord => {
  if (!(value instanceof Object)) {
    return false;
  }

  const prototype: object | null = Object.getPrototypeOf(value);

  return prototype === Object.prototype || prototype === null;
};

const cloneValue = (value: Held): Held => {
  if (Array.isArray(value)) {
    return value.map(cloneValue);
  }

  if (value instanceof Date) {
    return new Date(value);
  }

  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([name, held]) => [name, cloneValue(held)])
    );
  }

  return value;
};

/** Deep clone form data. Files and other immutable values stay the same objects. */
export const deepClone = <T>(value: T): T =>
  // SAFETY: form data is made of WalkValues, and a clone has the shape of its source.
  cloneValue(value as Held) as T;

/** `new FormData(form)` makes a new empty `File` each time for an unused file input. */
const equalFiles = (left: File, right: File): boolean =>
  left.name === right.name &&
  left.size === right.size &&
  left.type === right.type &&
  (left.size === 0 || left.lastModified === right.lastModified);

/** Deep equality for form data and defaults. */
export const deepEqual = (left: Held, right: Held): boolean => {
  if (Object.is(left, right)) {
    return true;
  }

  if (left instanceof Date && right instanceof Date) {
    return Object.is(left.getTime(), right.getTime());
  }

  if (left instanceof File && right instanceof File) {
    return equalFiles(left, right);
  }

  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((item, index) => deepEqual(item, right[index]))
    );
  }

  if (isRecord(left) && isRecord(right)) {
    const names = Object.keys(left);

    return (
      names.length === Object.keys(right).length &&
      names.every(
        (name) =>
          Object.hasOwn(right, name) && deepEqual(left[name], right[name])
      )
    );
  }

  return false;
};

/** A name with dots in it wins over the path it could stand for. */
const partsOf = (data: WalkRecord, path: string): string[] =>
  Object.hasOwn(data, path) ? [path] : path.split(".");

/** What is at a dotted path, or null where there is nothing. */
export const readPath = (
  data: WalkRecord,
  path: string
): { value: Held } | null => {
  let value: Held = data;

  for (const part of partsOf(data, path)) {
    if (!(value instanceof Object) || !Object.hasOwn(value, part)) {
      return null;
    }

    // SAFETY: a list reads like a record here, and the property is there.
    value = (value as WalkRecord)[part];
  }

  return { value };
};

/** Set what is at a dotted path of `data`, making the records and lists on the way. */
export const writePath = (
  data: WalkRecord,
  path: string,
  value: Held
): void => {
  const parts = partsOf(data, path);
  let target = data;

  for (const [index, part] of parts.slice(0, -1).entries()) {
    if (!Object.hasOwn(target, part) || !(target[part] instanceof Object)) {
      target[part] = /^\d+$/u.test(parts[index + 1] ?? "") ? [] : {};
    }

    // SAFETY: anything else was replaced just above; a list takes keys like a record.
    target = target[part] as WalkRecord;
  }

  target[parts.at(-1) ?? path] = value;
};

/** True when the page has the prop at a dotted path; `null` counts. */
export const hasPath = (data: PageProps, path: string): boolean => {
  // SAFETY: page props cross the wire as JSON.
  const found = readPath(data as WalkRecord, path);

  return found !== null && found.value !== undefined;
};

/** Escape an HTML attribute value. */
export const escapeAttr = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

/** Make a ref for the browser alone: ilha calls refs on the server as well. */
export const browserRef =
  (ref: (element: Element | null) => void) =>
  (element: Element | null): void => {
    if (globalThis.window !== undefined) {
      ref(element);
    }
  };
