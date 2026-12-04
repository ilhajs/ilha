// History (port of `@ui-sdk/solid`'s `history`: a pure re-export of
// `@ui-sdk/core/history`, with no reactivity to bind).
export {
  createHistory,
  describeEntry,
  stageChanges,
} from "@ui-sdk/core/history";

export type {
  HistoryEntry,
  HistoryOptions,
  StagedChange,
} from "@ui-sdk/core/history";
