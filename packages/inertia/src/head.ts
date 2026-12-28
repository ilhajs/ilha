import type { PageProps } from "@inertiajs/core";
import { Fragment, atom, context, watch } from "ilha";
import type { View } from "ilha";

import { HeadContext } from "./context";
import { escapeAttr } from "./utils";

interface HeadElementProps extends PageProps {
  dangerouslySetInnerHTML?: { __html?: string };
}

interface HeadNode {
  readonly type: unknown;
  readonly props: HeadElementProps;
  readonly children: View[];
}

const HEAD_TAGS = {
  base: true,
  link: true,
  meta: true,
  script: true,
  style: true,
  title: true,
} as const satisfies Record<string, true>;

const RAW_TAGS = {
  script: true,
  style: true,
} as const satisfies Record<string, true>;

const headNodeOf = (child: View): HeadNode | null => {
  if (!(child instanceof Object) || !("$$ilha" in child)) {
    return null;
  }

  // SAFETY: "$$ilha" marks ilha vnodes, which carry type, props, and children.
  return child as HeadNode;
};

const UNARY_TAGS = {
  area: true,
  base: true,
  br: true,
  col: true,
  embed: true,
  hr: true,
  img: true,
  input: true,
  keygen: true,
  link: true,
  meta: true,
  param: true,
  source: true,
  track: true,
  wbr: true,
} as const satisfies Record<string, true>;

const SKIP_ATTRS = {
  children: true,
  dangerouslySetInnerHTML: true,
  "head-key": true,
} as const satisfies Record<string, true>;

const renderAttrs = (props: HeadElementProps): string => {
  let out = "";

  for (const name of Object.keys(props)) {
    if (name in SKIP_ATTRS) {
      continue;
    }

    const raw = props[name];

    if (raw === null || raw === undefined || raw === false) {
      continue;
    }

    out += raw === true ? ` ${name}` : ` ${name}="${escapeAttr(String(raw))}"`;
  }

  return out;
};

/** Break up closing tags so inline scripts and styles survive the HTML parser. */
const breakClosing = (value: string): string => value.replaceAll("</", "<\\/");

const textOf = (child: View): string => {
  if (
    child === null ||
    child === undefined ||
    child === true ||
    child === false
  ) {
    return "";
  }

  if (child instanceof Object) {
    if (Array.isArray(child)) {
      let text = "";

      for (const item of child) {
        text += textOf(item);
      }

      return text;
    }

    return "";
  }

  return String(child);
};

const renderChild = (child: View): string => {
  if (
    child === null ||
    child === undefined ||
    child === true ||
    child === false
  ) {
    return "";
  }

  if (!(child instanceof Object)) {
    return escapeAttr(String(child));
  }

  if (Array.isArray(child)) {
    let html = "";

    for (const item of child) {
      html += renderChild(item);
    }

    return html;
  }

  const node = headNodeOf(child);

  if (node === null) {
    return "";
  }

  if (node.type === Fragment) {
    return node.children.map(renderChild).join("");
  }

  if (node.type instanceof Object) {
    return "";
  }

  // SAFETY: fragments and components are handled above; the rest are element name strings.
  const tag = node.type as string;

  if (!(tag in HEAD_TAGS)) {
    return "";
  }

  return renderNode(tag, node.props, node.children);
};

const renderNode = (
  tag: string,
  props: HeadElementProps,
  children: View[]
): string => {
  const key = props["head-key"];
  let html = `<${tag} data-inertia="${escapeAttr(key === undefined ? "" : String(key))}"${renderAttrs(props)}>`;

  if (tag in RAW_TAGS) {
    for (const child of children) {
      html += breakClosing(textOf(child));
    }

    const raw = props.dangerouslySetInnerHTML;

    if (raw?.__html) {
      html += breakClosing(raw.__html);
    }
  } else {
    for (const child of children) {
      html += renderChild(child);
    }

    const raw = props.dangerouslySetInnerHTML;

    if (raw?.__html) {
      html += raw.__html;
    }
  }

  if (!(tag in UNARY_TAGS)) {
    html += `</${tag}>`;
  }

  return html;
};

const renderHead = (children: View, title: string | undefined): string[] => {
  const list = Array.isArray(children) ? children : [children];
  const elements: string[] = [];

  for (const child of list) {
    const html = renderChild(child);

    if (html !== "") {
      elements.push(html);
    }
  }

  const hasTitle = elements.some((tag) => tag.startsWith("<title"));

  if (title !== undefined && !hasTitle) {
    elements.push(`<title data-inertia="">${escapeAttr(title)}</title>`);
  }

  return elements;
};

export interface HeadProps {
  title?: string;
  children?: View;
}

/**
 * Page head. Renders nothing; `title` and meta travel through core's head
 * manager into `<head>` on the client and into `head` on the server.
 */
export const Head = ({ children, title }: HeadProps): null => {
  const manager = context(HeadContext)();

  if (!manager) {
    throw new Error("Head must be used inside an Inertia app.");
  }

  const providerHolder = atom.lazy(() => manager.createProvider(), {
    snapshot: false,
  });

  if (globalThis.window === undefined) {
    providerHolder().update(renderHead(children ?? [], title));

    return null;
  }

  watch.once(() => () => {
    providerHolder().disconnect();
  });

  const provider = providerHolder();

  provider.reconnect();
  provider.update(renderHead(children ?? [], title));

  return null;
};
