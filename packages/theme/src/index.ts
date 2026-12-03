import type { Theme } from "@retail/types";
export const fallbackTheme: Theme = {
  primary: "#303030",
  primary_dark: "#161616",
  secondary: "#626262",
  background: "#F7F7F7",
  surface: "#FFFFFF",
  text_primary: "#171717",
  text_secondary: "#525252",
  silver_accent: "#A3A3A3",
  border: "#D4D4D4",
  button_text: "#FFFFFF",
  button_hover: "#161616",
  button_disabled: "#525252",
  font_family: "system-ui",
  border_radius: 12,
  spacing_unit: 4,
};
export function cssTokens(theme: Theme): Record<string, string> {
  return Object.fromEntries(
    Object.entries(theme).map(([key, value]) => [
      "--" + key.replaceAll("_", "-"),
      typeof value === "number" ? `${value}px` : value,
    ]),
  );
}
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * n[0]! + 0.7152 * n[1]! + 0.0722 * n[2]!;
  };
  const x = lum(a),
    y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export function nativeTokens(theme: Theme) {
  return {
    colors: theme,
    radius: theme.border_radius,
    space: (units: number) => units * theme.spacing_unit,
    fontFamily:
      theme.font_family === "system-ui" ? undefined : theme.font_family,
  };
}
