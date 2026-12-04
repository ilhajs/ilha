// Colors (port of `@ui-sdk/solid`'s `color`: a pure re-export of
// `@ui-sdk/core/color`, with no reactivity to bind).
export {
  colorDistance,
  contrastRatio,
  convertColor,
  formatColor,
  isInGamut,
  mixColor,
  parseColor,
  toGamut,
} from "@ui-sdk/core/color";

export type {
  Color,
  ColorFormat,
  ColorFormatOptions,
  ColorGamut,
  ColorHueInterpolation,
  ColorMixOptions,
  ColorSpace,
} from "@ui-sdk/core/color";
