import { describe, expect, it } from "bun:test";

import { deepClone, deepEqual, hasPath, writePath } from "./utils";

describe("deepEqual", () => {
  it("tells apart records with other names", () => {
    expect(deepEqual({ a: undefined }, { b: undefined })).toBe(false);
  });

  it("finds a clone equal, with dates and files in it", () => {
    const data = {
      at: new Date(0),
      blob: new Blob(["x"]),
      file: new File(["x"], "a.txt"),
      list: [{ a: 1 }, null],
    };

    expect(deepEqual(deepClone(data), data)).toBe(true);
    expect(deepEqual({ ...data, at: new Date(1) }, data)).toBe(false);
    expect(deepEqual({ ...data, file: new File(["xy"], "a.txt") }, data)).toBe(
      false
    );
  });
});

describe("paths", () => {
  it("see only what the server sent", () => {
    expect(hasPath({}, "constructor")).toBe(false);
    expect(hasPath({ a: { b: null } }, "a.b")).toBe(true);
    expect(hasPath({ a: { b: null } }, "a.b.c")).toBe(false);
    expect(hasPath({ list: [{ a: 1 }] }, "list.0.a")).toBe(true);
  });

  it("make lists for numbers and leave the prototype alone", () => {
    const data = {};
    writePath(data, "items.0.name", "Ada");
    writePath(data, "__proto__.polluted", true);

    expect(JSON.stringify(data)).toStartWith('{"items":[{"name":"Ada"}]');
    expect("polluted" in {}).toBe(false);
  });
});
