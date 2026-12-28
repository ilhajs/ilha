import type { HeadManager, Page } from "@inertiajs/core";
import { createContext } from "ilha";

/** The current Inertia page. Read it with `usePage()` inside a page. */
export const PageContext = createContext<Page | null>(null);

/** The Inertia head manager. `Head` writes through it; `createInertiaApp` owns it. */
export const HeadContext = createContext<HeadManager | null>(null);
