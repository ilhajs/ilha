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

/** Deep clone form data. `structuredClone` keeps `Blob`, `Date`, and files intact. */
export const deepClone = <T>(value: T): T => structuredClone(value);

const equalItems = (
  left: readonly WalkValue[],
  right: readonly WalkValue[]
): boolean => {
  if (left.length !== right.length) {
    return false;
  }

  for (let index = 0; index < left.length; index += 1) {
    // SAFETY: indices below length are WalkValues by the WalkValue contract.
    const leftItem = left[index] as WalkValue;
    // SAFETY: indices below length are WalkValues by the WalkValue contract.
    const rightItem = right[index] as WalkValue;

    if (!deepEqual(leftItem, rightItem)) {
      return false;
    }
  }

  return true;
};

const equalRecords = (left: WalkRecord, right: WalkRecord): boolean => {
  const names = Object.keys(left);

  if (names.length !== Object.keys(right).length) {
    return false;
  }

  for (const name of names) {
    if (!deepEqual(left[name], right[name])) {
      return false;
    }
  }

  return true;
};

const asRecord = (value: WalkValue): WalkRecord | null => {
  if (!(value instanceof Object) || Array.isArray(value)) {
    return null;
  }

  // SAFETY: only records reach here; primitives, Blobs, Dates, and arrays returned earlier.
  return value as WalkRecord;
};

/** Deep equality for form data and defaults. */
export const deepEqual = (left: WalkValue, right: WalkValue): boolean => {
  if (Object.is(left, right)) {
    return true;
  }

  if (
    left === null ||
    left === undefined ||
    right === null ||
    right === undefined
  ) {
    return false;
  }

  if (left instanceof Blob || right instanceof Blob) {
    return false;
  }

  if (left instanceof Date || right instanceof Date) {
    return false;
  }

  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right)) {
      return false;
    }

    return equalItems(left, right);
  }

  const leftRecord = asRecord(left);
  const rightRecord = asRecord(right);

  if (leftRecord === null || rightRecord === null) {
    return false;
  }

  return equalRecords(leftRecord, rightRecord);
};

/** True when every dotted segment of `path` exists in the page props. */
export const hasPath = (data: PageProps, path: string): boolean => {
  // SAFETY: page props cross the wire as JSON; anything else ends the walk below.
  let current = data as WalkValue | undefined;

  for (const part of path.split(".")) {
    if (current === null || current === undefined) {
      return false;
    }

    if (Array.isArray(current)) {
      const index = Number(part);

      if (!Number.isInteger(index)) {
        return false;
      }

      // SAFETY: array items are WalkValues by the WalkValue contract.
      current = current[index] as WalkValue | undefined;
    } else {
      const record = asRecord(current);

      if (record === null) {
        return false;
      }

      current = record[part];
    }
  }

  return current !== undefined;
};

/** Escape an HTML attribute value. */
export const escapeAttr = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
