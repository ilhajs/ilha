import { renderStaticHtml } from "@ui-sdk/core/renderer";
// Token input (port of `@ui-sdk/solid`'s `token-input`).
//
// Tokens render where the core puts their hosts: with `renderToken`, each
// host gets its own Ilha island mounted into it (Ilha has no portal, so a
// `mount` per host stands in for Solid's `<Portal>`); without it, tokens show
// as text the core writes itself.
import { tokenInput as tokenInputPrimitive } from "@ui-sdk/core/token-input";
import type {
  Token,
  TokenInputEditorProps,
  TokenInputEditorState,
  TokenInputOptions,
  TokenInputTokenState,
} from "@ui-sdk/core/token-input";
import {
  atom,
  context,
  createContext,
  mount,
  unsafe,
  untrack,
  watch,
} from "ilha";
import type { JSX } from "ilha/jsx-runtime";

import { EditorContext } from "./editor-context.ts";
import { joinField, useFieldControl } from "./field-context.ts";
import { omit, providePrimitive, usePart, usePrimitive } from "./primitive.ts";
import type { PartProps, PrimitiveHandle } from "./primitive.ts";

const TokenInputContext = createContext<PrimitiveHandle<
  typeof tokenInputPrimitive
> | null>(null);

const TokenContext = createContext<string | null>(null);

// Islands mount into a fresh root, so ilha handles from the main island
// can't cross into them. Custom tokens still work there: the host carries a
// plain remove callback and the parts below fall back to plain elements.
const TokenIslandContext = createContext<{
  remove: () => void;
} | null>(null);

function useTokenInput() {
  const input = context(TokenInputContext)();

  if (!input) {
    throw new Error("TokenInput parts must be used inside <TokenInput>.");
  }

  return input;
}

function useTokenId(part: string) {
  const id = context(TokenContext)();

  if (!id) {
    throw new Error(`<${part}> must be used inside renderToken.`);
  }

  return id;
}

/**
 * The props of `TokenInput`.
 * @stable
 */
type TokenInputProps = TokenInputOptions & {
  children?: JSX.Element;
  /** Renders each token the core can't show as text. Without it, tokens show as their labels. */
  renderToken?: (token: Token) => JSX.Element;
};

/**
 * Text with tokens in it, like an email's recipients. Type text, pick a
 * suggestion, and the text becomes a token.
 * @stable
 */
function TokenInput(props: TokenInputProps) {
  const field = useFieldControl();
  const { children, renderToken, ...options } = props;

  const input = usePrimitive(tokenInputPrimitive, () => ({
    ...options,
    name: props.name ?? field?.name(),
    disabled: props.disabled || field?.disabled(),
  }));

  // Whether custom token islands render: set once, and again when it flips.
  const customBox = atom.lazy(() => ({ custom: false }), { snapshot: false });
  const custom = !!renderToken;

  if (customBox().custom !== custom) {
    customBox().custom = custom;
    input.api.internal.setCustom(custom);
  }

  return (
    <TokenInputContext.Provider value={input}>
      <EditorContext.Provider value={() => input.api.editor}>
        {providePrimitive(input, () => (
          <>
            {children as JSX.Element}
            {formInput(input)}
            {renderToken ? (
              <TokenHosts input={input} renderToken={renderToken} />
            ) : null}
          </>
        ))}
      </EditorContext.Provider>
    </TokenInputContext.Provider>
  );
}

function TokenHosts(props: {
  input: PrimitiveHandle<typeof tokenInputPrimitive>;
  renderToken: (token: Token) => JSX.Element;
}) {
  // The hosts the core reports, mounted once each.
  const hosts = atom<
    readonly { id: string; token: Token; host: HTMLElement }[]
  >([], { snapshot: false });

  watch.once(() => {
    const read = () => {
      hosts.set(props.input.api.internal.hosts());
    };

    read();

    return props.input.instance.subscribe(read);
  });

  return (
    <>
      {hosts().map((entry) => (
        <TokenHost
          key={entry.id}
          entry={entry}
          renderToken={props.renderToken}
          input={props.input}
        />
      ))}
    </>
  );
}

function TokenHost(props: {
  entry: { id: string; token: Token; host: HTMLElement };
  renderToken: (token: Token) => JSX.Element;
  input: PrimitiveHandle<typeof tokenInputPrimitive>;
}) {
  watch.once(() => {
    const token = untrack(() => props.entry.token);
    const id = untrack(() => props.entry.id);

    // Islands mount into a fresh root: ilha handles can't cross, but plain
    // core calls can, so removal rides along as a callback.
    const remove = () => {
      props.input.api.removeToken(id);
    };

    const release = mount(props.entry.host, () => (
      <TokenIslandContext.Provider value={{ remove }}>
        <TokenContext.Provider value={props.entry.id}>
          {props.renderToken(token)}
        </TokenContext.Provider>
      </TokenIslandContext.Provider>
    ));

    return () => release();
  });

  return null;
}

function formInput(input: PrimitiveHandle<typeof tokenInputPrimitive>) {
  const part = input.slot("form-input");

  return part.name ? <textarea {...part} /> : null;
}

/**
 * The text you type, with the tokens in it.
 * @stable
 */
function TokenInputEditor(
  props: Omit<PartProps<"div", TokenInputEditorState>, "children"> &
    TokenInputEditorProps
) {
  const input = useTokenInput();
  const field = useFieldControl(props);
  const part = () => ({ placeholder: props.placeholder });
  // The first value as markup, so the editor shows it before the core binds.
  // `data-morph-preserve` then hands the subtree to the core: the core adopts
  // this markup on bind and repaints it live, and Ilha's morph would
  // otherwise strip the tokens it paints on every re-render (unlike Solid,
  // which leaves undeclared children alone). Later value changes flow
  // through the core alone; this markup is only the first paint.
  const html = renderStaticHtml(input.state.value, input.api.internal.describe);

  const own = {
    ...omit(props, "placeholder"),
    "data-morph-preserve": "children",
    get children() {
      return unsafe(html);
    },
  };

  return usePart(input, "editor", part, joinField(field, own, "div"), "div");
}

/**
 * One token. Only renders inside `renderToken`, which names the token it is.
 * @stable
 */
function TokenInputToken(props: PartProps<"span", TokenInputTokenState>) {
  const island = context(TokenIslandContext)();
  const id = useTokenId("TokenInputToken");

  if (island === null) {
    const input = useTokenInput();

    return usePart(input, "token", () => ({ id, token: id }), props, "span");
  }

  return <span {...(props as Record<string, unknown>)} />;
}

/**
 * Removes the token. Only renders inside `renderToken`, which names the token it is.
 * @stable
 */
function TokenInputTokenRemove(props: PartProps<"span">) {
  const island = context(TokenIslandContext)();
  const id = useTokenId("TokenInputTokenRemove");
  void id;

  if (island === null) {
    const input = useTokenInput();

    return usePart(
      input,
      "token-remove",
      () => ({ id, token: id }),
      props,
      "span"
    );
  }

  const { onkeydown, ...rest } = props as Record<string, unknown> & {
    onkeydown?: (event: KeyboardEvent) => void;
  };

  return (
    <span
      {...rest}
      onclick={() => island.remove()}
      onkeydown={(event: KeyboardEvent) => {
        if (typeof onkeydown === "function") {
          onkeydown(event);
        }

        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          island.remove();
        }
      }}
    />
  );
}

export {
  createTokenInputController,
  defaultCodec,
  fromText,
  toLabel,
  toText,
} from "@ui-sdk/core/token-input";

export type {
  TokenCodec,
  TokenDeletion,
  TokenInputApi,
  TokenInputChangeOptions,
  TokenInputController,
  TokenInputEditorProps,
  TokenInputEditorState,
  TokenInputOptions,
  TokenInputPrimitive,
  TokenInputTokenProps,
  TokenInputTokenState,
  TokenInputSubmitDetails,
  TokenInputValue,
  TokenInputValueChangeDetails,
  TokenInputValueChangeReason,
  TokenInsert,
  TextEditorAdapter,
  TextRange,
  Token,
  UndoStackOptions,
} from "@ui-sdk/core/token-input";

export {
  TokenInput,
  TokenInputEditor,
  type TokenInputProps,
  TokenInputToken,
  TokenInputTokenRemove,
};
