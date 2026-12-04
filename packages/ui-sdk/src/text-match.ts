// Text matching (port of `@ui-sdk/solid`'s `text-match`: a pure re-export of
// `@ui-sdk/core/text-match`, with no reactivity to bind).
export {
  fuzzyScore,
  matchRanges,
  matchSegments,
} from "@ui-sdk/core/text-match";

export type { MatchRange, MatchSegment } from "@ui-sdk/core/text-match";
