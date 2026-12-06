import { ilhaError } from "./diagnostics.ts";
import {
  isBigInt,
  isBoolean,
  isFunction,
  isNumber,
  isObject,
  isString,
  isSymbol,
} from "./shared.ts";
import type { JsonText } from "./types.ts";

const MAX_SNAPSHOT_CHARS = 256 * 1024;
const MAX_SNAPSHOT_DEPTH = 32;
const UNSAFE_KEY = /^(?:__proto__|constructor|prototype)$/u;

/** JSON values accepted in SSR hydrate snapshots. */
export type SnapshotValue =
  | JsonText
  | SnapshotObject
  | readonly SnapshotValue[];

export interface SnapshotObject {
  readonly [key: string]: SnapshotValue | undefined;
}

type SnapshotContainer = SnapshotObject | readonly SnapshotValue[];

/** Container nesting depth of a parsed JSON value. */
const depthOf = (value: SnapshotValue | undefined): number => {
  if (!Array.isArray(value) && !isObject(value)) {
    return 0;
  }

  let max = 0;

  for (const child of Object.values(value)) {
    max = Math.max(max, depthOf(child));
  }

  return max + 1;
};

const isPlainObject = (value: SnapshotContainer): boolean => {
  const proto: unknown = Object.getPrototypeOf(value);

  return proto === Object.prototype || proto === null;
};

const describeObject = (value: SnapshotContainer): string => {
  const ctor: unknown = value.constructor;

  if (ctor !== null && ctor !== undefined) {
    const name: unknown = Object.getOwnPropertyDescriptor(ctor, "name")?.value;

    if (isString(name) && name.length > 0) {
      return name;
    }
  }

  return "non-plain object";
};

const findNonSerializableKind = (
  value: SnapshotValue | undefined,
  seen: Set<SnapshotContainer>
): string | undefined => {
  if (isNumber(value)) {
    // JSON.stringify turns NaN and ±Infinity into null.
    return Number.isFinite(value) ? undefined : "non-finite number";
  }

  if (
    value === null ||
    value === undefined ||
    isString(value) ||
    isBoolean(value)
  ) {
    return undefined;
  }

  if (isFunction(value)) {
    return "function";
  }

  if (isSymbol(value)) {
    return "symbol";
  }

  if (isBigInt(value)) {
    return "bigint";
  }

  if (Array.isArray(value)) {
    if (seen.has(value)) {
      return "circular reference";
    }

    seen.add(value);

    for (const item of value) {
      const bad = findNonSerializableKind(item, seen);

      if (bad !== undefined) {
        return bad;
      }
    }

    seen.delete(value);

    return undefined;
  }

  if (isObject(value)) {
    if (!isPlainObject(value)) {
      return describeObject(value);
    }

    if (seen.has(value)) {
      return "circular reference";
    }

    if (Object.getOwnPropertySymbols(value).length > 0) {
      return "symbol key";
    }

    seen.add(value);

    for (const child of Object.values(value)) {
      const bad = findNonSerializableKind(child, seen);

      if (bad !== undefined) {
        return bad;
      }
    }

    seen.delete(value);
  }

  return undefined;
};

/** Throw `ILHA008` when `values` holds anything `JSON.stringify` would strip or reject. */
export const assertSnapshotSerializable = (
  values: readonly SnapshotValue[]
): void => {
  const kind = findNonSerializableKind(values, new Set());

  if (kind !== undefined) {
    throw ilhaError("ILHA008", kind);
  }
};

export const encodeSnapshot = (values: readonly SnapshotValue[]): string => {
  assertSnapshotSerializable(values);

  return JSON.stringify({ v: values });
};

/** Parse a snapshot; oversized, too deep, or malformed input yields `undefined`. */
export const decodeSnapshot = (raw: string): SnapshotValue[] | undefined => {
  if (raw.length > MAX_SNAPSHOT_CHARS) {
    return undefined;
  }

  let parsed: SnapshotValue | undefined;

  try {
    // The reviver drops prototype-polluting keys at every level.
    parsed = JSON.parse(raw, (k: string, v: SnapshotValue) =>
      UNSAFE_KEY.test(k) ? undefined : v
    );
  } catch {
    return undefined;
  }

  if (!isObject(parsed) || depthOf(parsed) > MAX_SNAPSHOT_DEPTH) {
    return undefined;
  }

  const values = "v" in parsed ? parsed.v : undefined;

  return Array.isArray(values) ? values : undefined;
};
