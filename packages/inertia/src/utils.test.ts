import { describe, expect, it } from "bun:test";

import { deepClone, deepEqual, hasPath, removePath, writePath } from "./utils";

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
  });

  it("takes only empty files for the same by their names", () => {
    const at = { lastModified: 1 };

    expect(deepEqual(new File(["a"], "f", at), new File(["b"], "f", at))).toBe(
      false
    );
    expect(deepEqual(new File([], ""), new File([], ""))).toBe(true);
  });

  it("sees the holes of a list", () => {
    expect(deepEqual(Array.from({ length: 2 }), ["a", "b"])).toBe(false);
    // oxlint-disable-next-line unicorn/no-new-array -- a list of holes
    expect(deepEqual(new Array(2), ["a", "b"])).toBe(false);
  });
});

describe("deepClone", () => {
  it("copies records without a prototype", () => {
    const data = Object.assign(Object.create(null), { name: "old" });
    const copy = deepClone(data);
    copy.name = "new";

    expect(data.name).toBe("old");
  });
});

describe("paths", () => {
  it("see only what the server sent", () => {
    expect(hasPath({}, "constructor")).toBe(false);
    expect(hasPath({ a: { b: null } }, "a.b")).toBe(true);
    expect(hasPath({ a: { b: null } }, "a.b.c")).toBe(false);
    expect(hasPath({ list: [{ a: 1 }] }, "list.0.a")).toBe(true);
  });

  it("take out one field or list item", () => {
    const data = { a: { b: 1, c: 2 }, list: [1, 2] };
    removePath(data, "a.b");
    removePath(data, "list.0");
    removePath(data, "none.at.all");

    expect(JSON.stringify(data)).toBe('{"a":{"c":2},"list":[2]}');
  });

  it("make lists for numbers and leave the prototype alone", () => {
    const data = {};
    writePath(data, "items.0.name", "Ada");
    writePath(data, "__proto__.polluted", true);

    expect(JSON.stringify(data)).toStartWith('{"items":[{"name":"Ada"}]');
    expect("polluted" in {}).toBe(false);
  });
});
