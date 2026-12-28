import { describe, expect, it } from "bun:test";

import type { InertiaForm } from "./form";
import { useForm } from "./form";
import { Link } from "./link";
import { usePage } from "./use-page";

interface Draft {
  title: string;
  seats: number;
}

/** Never called: `tsc` checks the types. */
export const typeAnchors = (): InertiaForm<Draft> => {
  const form = useForm<Draft>({ seats: 1, title: "" });
  const title: string = form.data.title;
  form.setData("title", title);
  // @ts-expect-error -- the form has no such field
  form.setData("place", "Lisbon");
  // @ts-expect-error -- seats is a number
  const seats: string = form.data.seats;
  const user: string = usePage<{ user: string }>().props.user;
  // @ts-expect-error -- a link needs an address
  Link({ children: [seats, user] });

  return form;
};

describe("types", () => {
  it("are checked by tsc", () => {
    expect(typeAnchors).toBeInstanceOf(Function);
  });
});
