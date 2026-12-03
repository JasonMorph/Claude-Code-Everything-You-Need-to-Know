import { useEffect, useId, useState } from "react";
import { Button } from "../components/Button";
import { Segmented } from "../components/Segmented";
import { applyMotion, applyTheme } from "../lib/settings";
import { useMotionChoice, useThemeChoice } from "../lib/page";
import { useSlots } from "../mount/context";
import { pageIndex } from "../pages/fetch";
import { useSoundSwitch } from "../scene/sound/context";
import { WorkFolders } from "./WorkFolders";

const THEMES = [
  { value: "system", label: "System" },
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
] as const;

const MOTIONS = [
  { value: "system", label: "System" },
  { value: "reduce", label: "Reduced" },
  { value: "full", label: "Full" },
] as const;

// A mount's motionModes "full-static": Static is stored as "reduce".
const FULL_OR_STATIC = [
  { value: "full", label: "Full motion" },
  { value: "reduce", label: "Static" },
] as const;

const SOUNDS = [
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
] as const;

const COMMIT = /^[0-9a-f]{40}$/;
const SHORT_COMMIT = 12;

type Release =
  { state: "loading" } | { state: "ready"; ref: string } | { state: "failed" };

function releaseText(release: Release): string {
  if (release.state === "loading") return "Release: loading";
  if (release.state === "failed") return "Release: unavailable";
  return COMMIT.test(release.ref)
    ? `Built from commit ${release.ref.slice(0, SHORT_COMMIT)}`
    : `Release ${release.ref}`;
}

/**
 * The Settings panel's body: the theme and motion choices, and the sound
 * choice where the page has sound, which apply at once and stay in this
 * browser; the Work folders slot; Help, which shows How it works again and
 * opens the reference pages in the page panel; and the release the pages came from,
 * read from the page index when the panel opens. A mount adds its own
 * sections after Work folders and may hide Work folders, the release, the
 * Codespace line and Motion, or offer Motion as Full motion or Static.
 */
export function SettingsBody({
  onOpenPage,
  onShowHowItWorks,
  onShowMeAround,
}: {
  onOpenPage: (path: string) => void;
  onShowHowItWorks: () => void;
  /** On a step's screen: the tour of it. */
  onShowMeAround?: (() => void) | undefined;
}) {
  // Read from <html>, so the top bar's theme switch and this control agree,
  // and each shows what this page runs, not what another tab last stored.
  const theme = useThemeChoice();
  const motion = useMotionChoice();
  const [release, setRelease] = useState<Release>({ state: "loading" });
  // Only a page with the Scene has sound to turn off.
  const sound = useSoundSwitch();
  const foldersId = useId();
  const helpId = useId();
  const { settingsSections = [], settingsHide = [], motionModes } = useSlots();
  const shows = (part: (typeof settingsHide)[number]) =>
    !settingsHide.includes(part);

  useEffect(() => {
    let live = true;
    pageIndex().then(
      (index) => {
        if (live) setRelease({ state: "ready", ref: index.ref });
      },
      () => {
        if (live) setRelease({ state: "failed" });
      },
    );
    return () => {
      live = false;
    };
  }, []);

  return (
    <>
      <Segmented
        legend="Theme"
        options={THEMES}
        value={theme}
        onChange={(choice) => {
          applyTheme(choice);
        }}
      />
      {shows("motion") && motionModes === "full-static" && (
        <Segmented
          legend="Motion"
          options={FULL_OR_STATIC}
          value={motion === "reduce" ? "reduce" : "full"}
          onChange={(choice) => {
            applyMotion(choice);
          }}
        />
      )}
      {shows("motion") && motionModes !== "full-static" && (
        <Segmented
          legend="Motion"
          options={MOTIONS}
          value={motion}
          onChange={(choice) => {
            applyMotion(choice);
          }}
        />
      )}
      {sound !== null && (
        <Segmented
          legend="Sound"
          options={SOUNDS}
          value={sound.muted ? "off" : "on"}
          onChange={(choice) => {
            sound.setMuted(choice === "off");
          }}
        />
      )}
      {shows("work-folders") && (
        <section
          aria-labelledby={foldersId}
          data-settings="work-folders"
          className="grid gap-2"
        >
          <h3 id={foldersId} className="text-sm font-semibold">
            Work folders
          </h3>
          <WorkFolders />
        </section>
      )}
      {settingsSections.map((Section, i) => (
        <Section key={i} />
      ))}
      <section aria-labelledby={helpId} className="grid gap-2">
        <h3 id={helpId} className="text-sm font-semibold">
          Help
        </h3>
        <Button
          variant="ghost"
          size="sm"
          className="w-fit"
          onClick={onShowHowItWorks}
        >
          How it works
        </Button>
        {onShowMeAround && (
          <Button
            variant="ghost"
            size="sm"
            className="w-fit"
            onClick={onShowMeAround}
          >
            Show me around
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="w-fit"
          aria-haspopup="dialog"
          onClick={() => {
            onOpenPage("docs/reference/commands.md");
          }}
        >
          Commands by level
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="w-fit"
          aria-haspopup="dialog"
          onClick={() => {
            onOpenPage("docs/reference/glossary.md");
          }}
        >
          Glossary
        </Button>
        <p className="text-sm text-muted">
          An independent educational project. Not affiliated with or endorsed by
          Anthropic.
        </p>
      </section>
      {shows("release") && (
        <p
          className="text-sm text-muted"
          data-ref={release.state === "ready" ? release.ref : undefined}
        >
          {releaseText(release)}
        </p>
      )}
      {shows("codespace") && (
        <p className="text-sm text-muted">
          In a Codespace, keep the port private: the app is for you alone.
        </p>
      )}
    </>
  );
}
