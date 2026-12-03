import { IconButton } from "../components/IconButton";
import { useResolvedTheme } from "../lib/page";
import { applyTheme } from "../lib/settings";

/**
 * The top bar's theme switch: one press shows the other theme and keeps it
 * as the Settings choice, so Settings' Theme control shows it too. The icon
 * and name say where it goes: a moon on the light theme, a sun on the dark.
 * Below the small breakpoint it steps out of the bar, which has no room
 * left for it beside a centred lesson cluster; Settings' Theme control
 * stays.
 */
export function ThemeToggle() {
  const shown = useResolvedTheme();
  const other = shown === "dark" ? "light" : "dark";
  return (
    <IconButton
      icon={other === "dark" ? "moon" : "sun"}
      label={`Switch to ${other} theme`}
      data-theme-toggle=""
      className="max-sm:hidden top-max-sm:hidden"
      onClick={() => {
        applyTheme(other);
      }}
    />
  );
}
