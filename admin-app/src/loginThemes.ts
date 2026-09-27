import theme01 from "./assets/login-themes/theme-01.png";
import theme02 from "./assets/login-themes/theme-02.png";
import theme03 from "./assets/login-themes/theme-03.png";
import theme04 from "./assets/login-themes/theme-04.png";
import theme05 from "./assets/login-themes/theme-05.png";
import theme06 from "./assets/login-themes/theme-06.png";
import theme07 from "./assets/login-themes/theme-07.png";
import theme08 from "./assets/login-themes/theme-08.png";
import theme09 from "./assets/login-themes/theme-09.png";
import theme10 from "./assets/login-themes/theme-10.png";

export type GateLayout =
  | "fullbleed-center"
  | "photo-left"
  | "dark-center"
  | "brand-left"
  | "top-banner"
  | "editorial"
  | "bottom-sheet"
  | "swiss"
  | "dual-photo"
  | "ticket";

export type LoginTheme = {
  id: string;
  name: string;
  layout: GateLayout;
  image: string;
  brandTone?: "navy" | "green" | "cream";
};

export function timeGreeting(now = new Date()) {
  const hour = now.getHours();
  if (hour < 12) return "Good morning.";
  if (hour < 17) return "Good afternoon.";
  return "Good evening.";
}

export const ADMIN_LOGIN_THEMES: LoginTheme[] = [
  { id: "01", name: "Glass office", layout: "fullbleed-center", image: theme01 },
  { id: "02", name: "Photo strip", layout: "photo-left", image: theme02 },
  { id: "03", name: "Dark vault", layout: "dark-center", image: theme03 },
  { id: "04", name: "Green split", layout: "brand-left", image: theme04, brandTone: "green" },
  { id: "05", name: "Top banner", layout: "top-banner", image: theme05 },
  { id: "06", name: "Editorial", layout: "editorial", image: theme06, brandTone: "cream" },
  { id: "07", name: "Bottom sheet", layout: "bottom-sheet", image: theme07 },
  { id: "08", name: "Minimal", layout: "swiss", image: theme08 },
  { id: "09", name: "Dual office", layout: "dual-photo", image: theme09 },
  { id: "10", name: "Ticket crest", layout: "ticket", image: theme10 },
];

const KEY = "lm_login_theme_admin_v1";

export function getAdminLoginThemeIndex() {
  try {
    const n = Number.parseInt(localStorage.getItem(KEY) || "0", 10);
    if (!Number.isFinite(n)) return 0;
    return ((n % ADMIN_LOGIN_THEMES.length) + ADMIN_LOGIN_THEMES.length) % ADMIN_LOGIN_THEMES.length;
  } catch {
    return 0;
  }
}

export function getAdminLoginTheme() {
  return ADMIN_LOGIN_THEMES[getAdminLoginThemeIndex()];
}

/** Call when locking Admin so the next unlock screen uses the next design. */
export function advanceAdminLoginTheme() {
  const next = (getAdminLoginThemeIndex() + 1) % ADMIN_LOGIN_THEMES.length;
  try {
    localStorage.setItem(KEY, String(next));
  } catch {
    /* ignore */
  }
  return next;
}
