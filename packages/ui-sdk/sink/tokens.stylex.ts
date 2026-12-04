import * as stylex from "@stylexjs/stylex";

export const colors = stylex.defineVars({
  canvas: "oklch(0.968 0.008 85)",
  paper: "oklch(0.968 0.008 85)",
  paper2: "oklch(0.944 0.011 83)",
  raised: "oklch(0.995 0.003 85)",
  ink: "oklch(0.22 0.015 60)",
  ink2: "oklch(0.45 0.018 62)",
  ink3: "oklch(0.62 0.016 70)",
  rule: "oklch(0.89 0.012 80)",
  signal: "oklch(0.64 0.19 38)",
});

export const fonts = stylex.defineVars({
  sans: "var(--font-geist), ui-sans-serif, system-ui, sans-serif",
  serif: 'var(--font-geist-serif-regular), "Times New Roman", Georgia, serif',
  mono: 'var(--font-geist-mono), ui-monospace, "SF Mono", monospace',
  pixel: "var(--font-geist-pixel-square), var(--font-geist-mono), monospace",
});

export const motion = stylex.defineVars({
  easeOut: "cubic-bezier(0.22, 1, 0.36, 1)",
  easeInOut: "cubic-bezier(0.65, 0, 0.35, 1)",
});
