import { IconButton } from "../components/IconButton";
import { useResolvedTheme } from "../lib/page";
import { applyTheme } from "../lib/settings";

/**
 * The top bar's theme switch: one press shows the other theme and keeps it
 * as the Settings choice, so Settings' Theme control shows it too. The icon
 * and name say where it goes: a moon on the light theme, a sun on the dark.
 */
export function ThemeToggle() {
  const shown = useResolvedTheme();
  const other = shown === "dark" ? "light" : "dark";
  return (
    <IconButton
      icon={other === "dark" ? "moon" : "sun"}
      label={`Switch to ${other} theme`}
      data-theme-toggle=""
      onClick={() => {
        applyTheme(other);
      }}
    />
  );
}
