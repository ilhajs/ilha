import { describe, expect, it } from "bun:test";

import type { InertiaForm } from "./form";
import { useForm } from "./form";
import { Link } from "./link";
import type { InertiaResolve } from "./types";
import { usePage } from "./use-page";

interface Draft {
  title: string;
  seats: number;
}

/** A page names the props it takes. */
export const resolveDraft: InertiaResolve = () => ({
  default: ({ title }: Draft) => title,
});

/** Never called: `tsc` checks the types. */
export const typeAnchors = (): InertiaForm<Draft> => {
  const form = useForm<Draft>({ seats: 1, title: "" });
  const title: string = form.data.title;
  form.setData("title", title);
  // @ts-expect-error -- the form has no such field
  form.setData("place", "Lisbon");
  // @ts-expect-error -- seats is a number
  form.setData("seats", "many");
  // @ts-expect-error -- a field needs a value
  form.setData("seats");
  // @ts-expect-error -- seats is a number
  form.setDefaults("seats", "many");
  form.setData({ seats: 2 });
  form.setData((draft) => ({ ...draft, seats: draft.seats + 1 }));
  form.setDefaults();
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
