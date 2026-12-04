<!-- The source of the practice copy's README for the Build real software course. Assembly (npm run live -- template) writes it to the copy as README.md and replaces each "quest-release:" link prefix with the guide repository's address at the release tag. Edit this file, not the generated README. Each "quest-raw:" prefix becomes the address of the file itself at the tag, so the images come from the guide repository and the copy carries none. -->

<div align="center">

<img src="quest-raw:assets/readme/pip-hello.gif" width="560" alt="Pip, Claude Code Quest's mascot, a small blocky orange robot with two antennas, waves hello under floating pixel crosses, then looks down at the page." />

# Claude Code practice: Juniper Street Bakery

Your practice copy for [Claude Code Quest](https://github.com/wesammustafa/Claude-Code-Quest)'s course Build real software with Claude Code.

</div>

Juniper Street Bakery needs a website, a back office and online ordering. You build all three with Claude Code, one level at a time. This copy holds the app that walks you through the lessons, each lesson's starting files, and a check for every lesson.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="quest-raw:assets/readme/questerm-course-dark.gif" />
  <img src="quest-raw:assets/readme/questerm-course-light.gif" width="830" alt="Three course cards, one per level. Beginner, The bakery's website: four pages checked at phone and desktop width, then LAUNCH.md, which shows Nadia why every fact is right; 6 lessons and 1 lab. Intermediate, The back office: a staff tool where Theo takes phone orders into pickup slots, sees orders and stock and prints allergen labels, plus the kit that lets Sam extend it; 6 lessons and 3 labs. Advanced, Online ordering: the website's order page, the back office and the kitchen list on one API, released through CI, with dots of light carrying an order along the wires through /api/orders; 6 lessons and 4 labs. Each card ends with the level's row of Badges." />
</picture>

An independent educational project. Not affiliated with or endorsed by Anthropic.

## Start

You need Node.js 22 or later and git. There is nothing to install with npm.

At the root of your copy, start Claude Code Quest:

```bash
npm run learn
```

It prints a link and opens your browser there. If the browser does not open, open the printed link yourself. If the page asks for a fresh link, press Enter in the terminal that runs `npm run learn`.

When a lesson comes on screen, the app lays that lesson's starting files in `project/`, a git repository of its own, and its terminal opens there. You start Claude Code in that terminal.

Claude Code Quest runs each check with the PATH of the terminal that started it. If you install Claude Code or another tool, or change your PATH, while it runs, stop it and run `npm run learn` again from a new terminal window at the root of your copy.

## What each folder is

- `project/`: the bakery's repository as it stands on the lesson's day, laid by the app. This is where you work, and where Claude Code runs. Your copy's `.gitignore` keeps it out of your copy's own commits.
- `lessons/`: each lesson's starting files, which the app lays in `project/`. Claude Code's files in them carry inert names (`dot-claude/`, `CLAUDE.example.md`, `dot-mcp.json`) until the app lays them.
- `origin/`: the tools that give some lessons a practice remote of their own, inside `project/`.
- `checks/`: the check for each lesson.
- `learn/`: Claude Code Quest, built for this release. It is generated: never edit it.
- `.practice/`: Claude Code Quest's saved progress, and each lesson's folder set aside while another lesson is on screen.

## Check your work

Claude Code Quest runs each check for you. To run one yourself, from the root of your copy, with that lesson laid in `project/`:

```bash
npm run check -- b-1
```

Each item prints `PASS` or `FAIL`, with a hint for what to fix.

## Reference solutions

Each lesson has a reference solution at the release this copy came from. Read it after an honest attempt:

- Beginner: [b-1](quest-release:courses/real-world/solutions/b-1/), [b-2](quest-release:courses/real-world/solutions/b-2/), [b-6](quest-release:courses/real-world/solutions/b-6/), [b-4](quest-release:courses/real-world/solutions/b-4/), [b-5](quest-release:courses/real-world/solutions/b-5/), [capstone](quest-release:courses/real-world/solutions/b-capstone/), lab [b-3](quest-release:courses/real-world/solutions/b-3/)
- Intermediate: [i-2](quest-release:courses/real-world/solutions/i-2/), [i-1](quest-release:courses/real-world/solutions/i-1/), [i-4](quest-release:courses/real-world/solutions/i-4/), [i-6](quest-release:courses/real-world/solutions/i-6/), [i-7](quest-release:courses/real-world/solutions/i-7/), [capstone](quest-release:courses/real-world/solutions/i-capstone/), labs [i-3](quest-release:courses/real-world/solutions/i-3/), [i-5](quest-release:courses/real-world/solutions/i-5/), [i-8](quest-release:courses/real-world/solutions/i-8/)
- Advanced: [a-2](quest-release:courses/real-world/solutions/a-2/), [a-8](quest-release:courses/real-world/solutions/a-8/), [a-7](quest-release:courses/real-world/solutions/a-7/), [a-9](quest-release:courses/real-world/solutions/a-9/), [a-6](quest-release:courses/real-world/solutions/a-6/), [capstone](quest-release:courses/real-world/solutions/a-capstone/), labs [a-1](quest-release:courses/real-world/solutions/a-1/), [a-3](quest-release:courses/real-world/solutions/a-3/), [a-4](quest-release:courses/real-world/solutions/a-4/), [a-5](quest-release:courses/real-world/solutions/a-5/)

## License

This copy is under the [guide repository's license](quest-release:LICENSE) at this release, and `learn/THIRD-PARTY-NOTICES.txt` holds the license notice of every package the app bundles.
