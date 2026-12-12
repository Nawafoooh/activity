// نظام التصميم — انظر docs/DESIGN_SYSTEM.md
// الألوان مستوحاة من هوية وزارة التعليم (الأخضر المزرق) مع لون "التمر" للتميز فقط.
export const color = {
  ink: "#12302F",
  inkSoft: "#3D5755",
  muted: "#647A77",
  teal: "#0F7A72",
  tealDeep: "#0A5550",
  tealBright: "#14A093",
  mist: "#E7F1EF",
  mistDeep: "#D3E6E2",
  paper: "#F6F9F8",
  white: "#FFFFFF",
  line: "#DDE7E4",
  date: "#A9782A",
  dateWash: "#F6EEDF",
  danger: "#B3402E",
  dangerWash: "#FBEAE6",
  success: "#2F7D4F",
} as const;

export const radius = { sm: "8px", md: "14px", lg: "22px", pill: "999px" } as const;
export const space = (n: number) => `${n * 4}px`;
export const bp = { md: "@media (min-width: 720px)", lg: "@media (min-width: 1040px)", xl: "@media (min-width: 1280px)" } as const;
export const font = {
  ui: `"IBM Plex Sans Arabic", system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif`,
  read: `"Noto Naskh Arabic", "IBM Plex Sans Arabic", serif`,
} as const;
// سلّم الخطوط (نسبة 1.2 تقريباً)
export const type = {
  xs: "0.75rem", sm: "0.8125rem", base: "1rem", md: "1.125rem", lg: "1.375rem", xl: "1.75rem", xxl: "2.25rem", display: "3rem",
} as const;
export const ease = [0.22, 1, 0.36, 1] as const;
