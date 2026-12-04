<a id="claude-code-everything-you-need-to-know-"></a>
<div align="center">

<!-- Rendered on 2026-11-05 from Pip's rig (quest/client/pip/pip.riv) in Claude Code Quest's web runtime: his Greeting, then a look down at the button below. -->
<img src="assets/readme/pip-hello.gif" width="640" alt="Pip, Claude Code Quest's mascot, a small blocky orange robot with two antennas, waves hello under floating pixel crosses, then looks down at the Play free button below him." />

<a id="claude-code-everything-you-need-to-know"></a>
# Claude Code Quest

**Learn Claude Code by doing it, one small step at a time, with Pip cheering you on.**

<a id="start-in-3-steps"></a>
<a href="https://questerm.com"><img src="assets/readme/play-free-hero.svg" width="387" height="81" alt="Play free in your browser, nothing to install, on questerm.com" /></a>

<a href="#play-on-your-machine"><img src="assets/readme/play-local.svg" width="278" height="64" alt="Play on your machine, with your Claude subscription" /></a>&nbsp;&nbsp;<a href="https://buymeacoffee.com/questerm"><img src="assets/readme/coffee.svg" width="201" height="64" alt="Buy Pip a coffee, to keep Questerm free" /></a>

<sub><a href="#meet-pip">How it works</a> &nbsp;·&nbsp; <a href="#two-ways-to-play">Two ways to play</a> &nbsp;·&nbsp; <a href="#pick-your-level">The three levels</a> &nbsp;·&nbsp; <a href="#everything-in-the-guide">Every page</a></sub>

</div>

<a id="help-that-fades-as-you-learn"></a>
## Meet Pip

Juniper Street Bakery needs a website, a back office and online ordering, and you build all three with Claude Code. Read a step, try it in the terminal beside it, and the app checks your work. When it passes, Pip cheers.

<p align="center">
  <!-- Captured on 2026-11-02 from the Claude Code Quest app on its practice stream, against the guide baseline Claude Code v2.1.309 (stable). -->
  <img src="assets/readme/pip-step-done.gif" width="640" alt="In Claude Code Quest, the Learner corrects the claim in step 9 of Beginner lesson 1: the step's check passes, its progress dash turns green, Pip, a small blocky robot with two antennas, throws his arms up with sparks around him, and his speech bubble says That step is done." />
  <br />
  <sub><b>Do a step, and when it passes, Pip cheers with you.</b></sub>
</p>

Miss one, and he encourages you to try again. The help fades as you get the hang of each skill, from every command, to hints, to only the goal, until you do it on your own.

## Two ways to play

Both play the same course, with the same lessons and Badges, and Pip beside you. Start in your browser, and move to your machine when you want your real Claude Code. Progress doesn't carry over from one to the other.

### Play in your browser

**[Open questerm.com](https://questerm.com)** and start the first lesson. It's free and there's nothing to install. Claude there is simulated, so you need no Claude account: every reply is written in advance, and you practise the moves where a mistake costs nothing. The Beginner level needs no sign-up, and a free account opens Intermediate and Advanced and keeps your progress on every device.

<a id="install"></a><a id="try-it-now"></a>
### Play on your machine

The Local app plays the same lessons against your real Claude Code, in a terminal built into the app, and checks your own work on your machine. You need a Claude subscription (Pro, Max, Ultra, Team or Enterprise), a Claude Console account, or access through a supported cloud provider ([Quickstart](https://code.claude.com/docs/en/quickstart)), plus Node.js 22 or later and git.

1. **Make your practice copy.** Open [claude-code-practice](https://github.com/wesammustafa/claude-code-practice), select **Use this template** > **Create a new repository**, and clone your copy. Or open your copy in a Codespace.
2. **Start the app** at the root of your copy:

   ```bash
   npm run learn
   ```

3. **Start Claude Code in its terminal.** Claude Code Quest opens in your browser (in a Codespace, open the link it prints). Each lesson lays its starting files in `project/` and opens the app's terminal there: type `claude`, and follow the step.

The app itself has no AI in it, never runs Claude Code for you, and makes no request over the internet. Prefer to read? Every lesson works from its page alone.

<a id="already-have-a-practice-copy"></a>
<details>
<summary>Already have a practice copy?</summary>

A copy you made before the bakery course keeps its own lessons and app: run `npm run learn` in it as before. To play the bakery course on your machine, make a new copy from the template.

</details>

<a id="-choose-your-path"></a>
## Pick your level

One bakery, three levels, three pieces of real software. Start where you are and climb: every lesson earns a Badge, each level ends with a capstone that puts it all together, and optional labs go deeper. Not sure where you fit? Each level page opens with a "You're ready for this level if you can" list.

<!-- Pip's three portraits were rendered on 2026-11-05 from his rig (quest/client/pip/pip.riv) in Claude Code Quest's web runtime: Curious, Explaining and Success. -->
<img src="assets/readme/pip-curious.png" align="left" width="88" height="88" alt="Pip tilts his head under a pixel question mark, curious." />

### Beginner
**Start here if** you're new to Claude Code.<br clear="left" />

**You'll build** the bakery's website, and make it true before its address goes on the shop window.\
**You'll learn to** start Claude Code and check what it tells you, give it a clear job, check every claim, steer and undo, and show your work is ready.\
**You'll finish by** launching the website, with every fact on it backed by a source.\
**Badges:** Explorer&nbsp;· Planner&nbsp;· Checker&nbsp;· Navigator&nbsp;· Keeper&nbsp;· Beginner, and Builder in the lab\
<sub>5 lessons&nbsp;· a capstone&nbsp;· a lab&nbsp;· about 2 hours 15 minutes</sub>\
**[Start Beginner](courses/real-world/docs/beginner/README.md)**

<img src="assets/readme/pip-explaining.png" align="left" width="88" height="88" alt="Pip points a little stick at the Intermediate level, explaining." />

### Intermediate
**Start here if** you can do what Beginner teaches.<br clear="left" />

**You'll build** a back office another developer can extend.\
**You'll learn to** decide what Claude remembers, turn a repeated job into a skill, decide what each part may touch, bring in a second reviewer, and connect an outside tool when it earns its place.\
**You'll finish by** handing the back office to Sam, who extends it with your kit in a fresh session.\
**Badges:** Organizer&nbsp;· Crafter&nbsp;· Guardian&nbsp;· Delegator&nbsp;· Connector&nbsp;· Intermediate, and Tuner, Enforcer and Curator in the labs\
<sub>5 lessons&nbsp;· a capstone&nbsp;· 3 labs&nbsp;· about 3 hours</sub>\
**[Start Intermediate](courses/real-world/docs/intermediate/README.md)**

<img src="assets/readme/pip-success.png" align="left" width="88" height="88" alt="Pip throws both arms up in a burst of sparks." />

### Advanced
**Start here if** you can do what Intermediate teaches.<br clear="left" />

**You'll build** an online ordering system you can release.\
**You'll learn to** split the work, reconcile findings that disagree, bound an unattended run, recover from a partial failure, and share a workflow with its limits.\
**You'll finish by** calling go or no-go on launch day for online ordering, with the evidence.\
**Badges:** Strategist&nbsp;· Arbiter&nbsp;· Warden&nbsp;· Mender&nbsp;· Steward&nbsp;· Advanced, and Brancher, Orchestrator, Scripter and Automator in the labs\
<sub>5 lessons&nbsp;· a capstone&nbsp;· 4 labs&nbsp;· about 3 hours 30 minutes</sub>\
**[Start Advanced](courses/real-world/docs/advanced/README.md)**

<p align="center">
  <!-- Captured on 2026-11-02 from the Claude Code Quest app on its practice stream, against the guide baseline Claude Code v2.1.309 (stable); trimmed and re-encoded on 2026-11-05. -->
  <img src="assets/readme/pip-level-done.gif" width="320" alt="On Beginner level complete, Pip throws his arms up in a burst of sparks above the level's six badges and the Start the Intermediate level button." />
  <br />
  <sub><b>Finish a level, and Pip throws a party.</b></sub>
</p>

## Keep Pip awake

<!-- Rendered on 2026-11-05 from Pip's rig (quest/client/pip/pip.riv) in Claude Code Quest's web runtime: his Sleep mode. -->
<img src="assets/readme/pip-asleep.gif" align="right" width="180" alt="Pip dozes, slumped low, his eyelids drooping halfway now and then while a small pixel z and then a big Z drift up above his head." />

Claude Code Quest is free, and so is Questerm. They stay that way because the people who enjoy them chip in: every coffee goes toward keeping Questerm online and building the next lesson.

If Pip helped you learn something, buy him one. He'll be wide awake for the next learner.

<a href="https://buymeacoffee.com/questerm"><img src="assets/readme/coffee-big.svg" width="309" height="77" alt="Buy Pip a coffee on buymeacoffee.com/questerm" /></a>
<br clear="right" />

<a id="-whats-inside"></a><a id="-reading-tips"></a>
## Everything in the guide

<details>
<summary>Every page of the course, by level</summary>

**Beginner:** [Level index](courses/real-world/docs/beginner/README.md) · [Start Claude Code and check what it tells you](courses/real-world/docs/beginner/01-start-and-check.md) · [Give Claude a clear job](courses/real-world/docs/beginner/02-give-claude-a-clear-job.md) · [Check every claim before anyone relies on it](courses/real-world/docs/beginner/03-check-every-claim.md) · [Steer, undo and start fresh](courses/real-world/docs/beginner/04-steer-undo-and-start-fresh.md) · [Hand it over: show it is ready](courses/real-world/docs/beginner/05-hand-it-over.md) · [Capstone](courses/real-world/docs/beginner/capstone.md) · Lab: [From request to commit in code](courses/real-world/docs/beginner/lab-request-to-commit.md)

**Intermediate:** [Level index](courses/real-world/docs/intermediate/README.md) · [Decide what Claude should remember](courses/real-world/docs/intermediate/01-decide-what-to-remember.md) · [Turn a repeated job into a skill](courses/real-world/docs/intermediate/02-turn-a-repeated-job-into-a-skill.md) · [Decide what each part may touch](courses/real-world/docs/intermediate/03-decide-what-each-part-may-touch.md) · [Bring in a second reviewer](courses/real-world/docs/intermediate/04-bring-in-a-second-reviewer.md) · [Connect an outside tool when it earns its place](courses/real-world/docs/intermediate/05-connect-an-outside-tool.md) · [Capstone](courses/real-world/docs/intermediate/capstone.md) · Labs: [Model and effort, one variable at a time](courses/real-world/docs/intermediate/lab-model-and-effort.md) · [Hooks that fail closed](courses/real-world/docs/intermediate/lab-hooks-fail-closed.md) · [Evaluate, trial and share a plugin](courses/real-world/docs/intermediate/lab-evaluate-and-share-a-plugin.md)

**Advanced:** [Level index](courses/real-world/docs/advanced/README.md) · [Choose how to split the work](courses/real-world/docs/advanced/01-split-the-work.md) · [Reconcile conflicting findings](courses/real-world/docs/advanced/02-reconcile-findings.md) · [Bound an unattended run](courses/real-world/docs/advanced/03-bound-an-unattended-run.md) · [Recover from a partial failure](courses/real-world/docs/advanced/04-recover-from-a-partial-failure.md) · [Share the workflow with its limits](courses/real-world/docs/advanced/05-share-the-workflow.md) · [Capstone](courses/real-world/docs/advanced/capstone.md) · Labs: [Parallel worktrees and real merges](courses/real-world/docs/advanced/lab-parallel-worktrees.md) · [Goals and saved workflows](courses/real-world/docs/advanced/lab-goals-and-workflows.md) · [Script Claude Code with `claude -p`](courses/real-world/docs/advanced/lab-script-claude-code.md) · [Claude review on a pull request](courses/real-world/docs/advanced/lab-release-review.md)

</details>

<details>
<summary>Every page of the guide</summary>

**Beginner:** [Level index](docs/beginner/README.md) · [Install, sign in and look around](docs/beginner/01-install-and-look-around.md) · [Permission modes and plan mode](docs/beginner/02-permission-modes-and-plan-mode.md) · [Your first change, from request to commit](docs/beginner/03-first-change.md) · [Keep a session on track](docs/beginner/04-keep-a-session-on-track.md) · [Project memory with CLAUDE.md](docs/beginner/05-project-memory.md) · [Capstone](docs/beginner/capstone.md)

**Beginner Electives:** [IDE extensions](docs/beginner/electives/ide-extensions.md) · [Screenshots and images](docs/beginner/electives/screenshots-and-images.md) · [The built-in teachers](docs/beginner/electives/built-in-teachers.md)

**Intermediate:** [Level index](docs/intermediate/README.md) · [Turn a repeated workflow into a skill](docs/intermediate/01-first-skill.md) · [Organize project memory and see what loaded](docs/intermediate/02-organize-memory.md) · [Pick the model and effort](docs/intermediate/03-model-and-effort.md) · [Permissions, settings scopes and the sandbox](docs/intermediate/04-permissions-and-sandbox.md) · [Enforce a rule with a hook](docs/intermediate/05-hooks.md) · [Delegate to a custom subagent](docs/intermediate/06-subagents.md) · [Connect a tool with MCP](docs/intermediate/07-mcp.md) · [Install and manage plugins](docs/intermediate/08-plugins.md) · [Capstone](docs/intermediate/capstone.md)

**Intermediate Electives:** [Skill patterns](docs/intermediate/electives/skill-patterns.md) · [Claude in Chrome](docs/intermediate/electives/claude-in-chrome.md) · [The status line](docs/intermediate/electives/status-line.md) · [Fast mode](docs/intermediate/electives/fast-mode.md)

**Advanced:** [Level index](docs/advanced/README.md) · [Parallel sessions with worktrees](docs/advanced/01-parallel-sessions.md) · [Choose an orchestration pattern](docs/advanced/02-orchestration-patterns.md) · [Run and save a dynamic workflow](docs/advanced/03-dynamic-workflows.md) · [Script Claude Code with `claude -p`](docs/advanced/04-headless.md) · [GitHub Actions](docs/advanced/05-github-actions.md) · [Share your setup with a team](docs/advanced/06-share-your-setup.md) · [Put bounds on autonomous runs](docs/advanced/07-bounded-runs.md) · [Capstone](docs/advanced/capstone.md) · [Beyond this guide](docs/advanced/beyond-this-guide.md)

**Advanced Electives:** [Agent teams](docs/advanced/electives/agent-teams.md) · [Agent view](docs/advanced/electives/agent-view.md) · [`/loop` and cloud scheduled tasks](docs/advanced/electives/goal-loop-routines.md) · [Testing and publishing a plugin](docs/advanced/electives/publish-a-plugin.md) · [Dev containers](docs/advanced/electives/dev-containers.md)

**Topics:** [All topics](docs/topics/README.md) · [Permissions and safety](docs/topics/permissions-and-safety.md) · [Memory and context](docs/topics/memory-and-context.md) · [Models, effort and cost](docs/topics/models-effort-and-cost.md) · [Skills](docs/topics/skills.md) · [Hooks](docs/topics/hooks.md) · [Subagents and parallel work](docs/topics/subagents-and-parallel-work.md) · [MCP](docs/topics/mcp.md) · [Plugins](docs/topics/plugins.md) · [Automation](docs/topics/automation.md)

**Reference:** [Reference index](docs/reference/README.md) · [Models and effort](docs/reference/models.md) · [Commands by level](docs/reference/commands.md) · [Feature map](docs/reference/feature-map.md) · [Further learning](docs/reference/further-reading.md) · [Glossary](docs/reference/glossary.md) · [Changelog](docs/reference/changelog.md)

**Examples:** [How to use the examples](examples/README.md)

</details>

<a id="how-the-guide-stays-current"></a>
[![Verified against Claude Code v2.1.308 (stable)](https://img.shields.io/badge/verified-v2.1.308_stable-2e6e57)](CHANGELOG.md#v202612---2026-11-01) [![Edition release date](https://img.shields.io/github/release-date/wesammustafa/Claude-Code-Quest?label=edition&color=2e6e57)](https://github.com/wesammustafa/Claude-Code-Quest/releases/latest) [![License: PolyForm Noncommercial 1.0.0](https://img.shields.io/badge/license-PolyForm_Noncommercial_1.0.0-5b6470)](LICENSE) [![Mentioned in Awesome Claude Code](https://awesome.re/mentioned-badge.svg)](https://github.com/hesreallyhim/awesome-claude-code)

<details>
<summary>How the guide stays current</summary>

- Every lesson page carries a Stamp: the Claude Code `stable` version its claims were checked against, and the date ([The stamp](CONTRIBUTING.md#the-stamp)).
- The checks are tested too: CI builds a fresh practice copy from this repo and shows every check failing on it and passing after a full replay of the lessons ([Guide checks](.github/workflows/checks.yml)).
- Scheduled checks keep watch between editions: external links and new `stable` releases weekly, and expiry markers daily. Each opens a tracking issue ([Maintainer routine](CONTRIBUTING.md#maintainer-routine)).
- The examples are inert until you copy them into a project, and they follow a [safety contract](CONTRIBUTING.md#adding-a-skill): local only (apart from the MCP lesson's pinned server), least privilege, and a smoke test that runs without Claude.

</details>

---

<div align="center">

**If Claude Code Quest helped you, a star helps other learners find it.**

Found something stale? [Report it with a source](https://github.com/wesammustafa/Claude-Code-Quest/issues/new?template=stale-content.yml). Stuck on a lesson? Use the link at the bottom of that lesson.

[PolyForm Noncommercial License 1.0.0](LICENSE) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)

<sub>Independent community guide, not affiliated with or endorsed by Anthropic.</sub>

</div>

<a id="links-from-the-previous-edition"></a><a id="sdlc"></a><a id="what-are-llms-and-how-do-they-differ-from-ai-tools-like-claude-code"></a><a id="what-is-claude-code"></a><a id="claude-code-setup"></a><a id="1-install"></a><a id="2-authenticate"></a><a id="3-run-your-first-prompt"></a><a id="prompt-engineering-deep-dive"></a><a id="1-explore--plan--code--commit"></a><a id="2-test-driven-workflow-write-tests--code--commit"></a><a id="4-optional-generate-a-claudemd"></a><a id="3-visual-iteration-code--screenshot--iterate--commit"></a><a id="claude-opus-46-the-latest-powerhouse"></a><a id="claude-opus-47-the-latest-flagship"></a><a id="the-claude-5-era-todays-model-lineup"></a><a id="effort-levels"></a><a id="4-effort-levels--how-hard-claude-thinks"></a><a id="claude-commands"></a><a id="built-in-slash-commands"></a><a id="day-1-essentials"></a><a id="custom-slash-commands"></a><a id="claude-skills"></a><a id="your-first-skill-in-3-minutes"></a><a id="want-more-depth"></a><a id="what-are-skills"></a><a id="built-in-vs-custom-skills"></a><a id="skills-faq"></a><a id="creating-custom-skills"></a><a id="available-skills-reference"></a><a id="using-skills-in-workflow"></a><a id="troubleshooting-skills"></a><a id="skills-best-practices"></a><a id="hooks"></a><a id="setting-up-claude-hooks"></a><a id="setting-up-hooks"></a><a id="hook-events"></a><a id="hook-input"></a><a id="hook-output"></a><a id="security-considerations"></a><a id="hook-execution-details-and-debugging"></a><a id="execution--debugging"></a><a id="2-general-purpose-subagents--when-one-claude-isnt-enough"></a><a id="3-specialized-subagents--drop-in-role-prompts"></a><a id="ai-agents"></a><a id="running-agents-in-parallel"></a><a id="subagents--running-agents-in-parallel"></a><a id="orchestrating-specialists-from-the-main-session"></a><a id="1-git-worktrees--parallel-branches-parallel-sessions"></a><a id="agent-teams-experimental---2026"></a><a id="agent-teams-experimental"></a><a id="enable-it"></a><a id="the-example-that-justifies-the-cost"></a><a id="staff-a-team-with-the-role-prompts-you-already-have"></a><a id="three-things-that-catch-people-out"></a><a id="monitoring-and-the-naming-trap"></a><a id="best-practices"></a><a id="dynamic-workflows"></a><a id="try-it-in-2-minutes--no-script-required"></a><a id="starting-your-own"></a><a id="beyond-one-terminal--the-2026-automation-surface"></a><a id="model-context-protocol-mcp"></a><a id="the-nm-problem-mcp-solves"></a><a id="three-pillars"></a><a id="the-mcp-registry--self-discovering-agents"></a><a id="the-mcp-ecosystem-today"></a><a id="fast-mode"></a><a id="fast-mode-"></a><a id="beyond-your-own-skills--the-ecosystem"></a><a id="featured-mcp-servers"></a><a id="more-mcp-servers-worth-knowing"></a><a id="super-claude-framework"></a><a id="the-bmad-method--ai-agent-framework"></a><a id="updates--deprecations-february-2026"></a><a id="updates--deprecations"></a><a id="updates--deprecations-as-of-july-2026"></a><a id="faq"></a><a id="references"></a><a id="steal-this-setup"></a><a id="5-bonus-steal-this-repos-setup"></a><a id="-when-to-use-what"></a>

<details>
<summary>Followed a link from an earlier edition?</summary>

The previous edition's README sections moved:

- **SDLC, what LLMs and Claude Code are, setup, install, sign-in and your first prompt:** moved to [Install, sign in and look around](docs/beginner/01-install-and-look-around.md).
- **Prompt engineering, explore-plan-code-commit and test-driven work:** moved to [Your first change, from request to commit](docs/beginner/03-first-change.md).
- **Generating a CLAUDE.md:** moved to [Project memory with CLAUDE.md](docs/beginner/05-project-memory.md).
- **Visual iteration with screenshots:** moved to [Give Claude a screenshot](docs/beginner/electives/screenshots-and-images.md).
- **The model lineup:** moved to [Models and effort](docs/reference/models.md).
- **Effort levels:** moved to [Pick the model and effort](docs/intermediate/03-model-and-effort.md).
- **Commands and day-one essentials:** moved to [Commands by level](docs/reference/commands.md).
- **Custom slash commands and skills:** moved to [Turn a repeated workflow into a skill](docs/intermediate/01-first-skill.md).
- **The skills reference and skills in a workflow:** moved to [Turn a repeated workflow into a skill](docs/intermediate/01-first-skill.md), which shows how to run a skill. The catalog of this repo's own skills and its workflow recipes were removed in edition v2026.10: see the [CHANGELOG](CHANGELOG.md#removed-live-config).
- **Skills troubleshooting and best practices:** moved to [Skill patterns](docs/intermediate/electives/skill-patterns.md).
- **Hooks:** moved to [Enforce a rule with a hook](docs/intermediate/05-hooks.md).
- **General-purpose and specialized subagents:** moved to [Delegate to a custom subagent](docs/intermediate/06-subagents.md). The drop-in role prompts were removed in edition v2026.10: see the [CHANGELOG](CHANGELOG.md#removed-listings).
- **AI agents and running agents in parallel:** moved to [Choose an orchestration pattern](docs/advanced/02-orchestration-patterns.md).
- **Git worktrees:** moved to [Parallel sessions with worktrees](docs/advanced/01-parallel-sessions.md).
- **Agent teams:** moved to [Agent teams](docs/advanced/electives/agent-teams.md).
- **Dynamic workflows:** moved to [Run and save a dynamic workflow](docs/advanced/03-dynamic-workflows.md).
- **The automation surface:** moved to [Feature map](docs/reference/feature-map.md).
- **Model Context Protocol (MCP):** moved to [Connect a tool with MCP](docs/intermediate/07-mcp.md).
- **Fast mode:** moved to [Fast mode](docs/intermediate/electives/fast-mode.md).
- **The skills ecosystem:** moved to [Install and manage plugins](docs/intermediate/08-plugins.md). The skills ecosystem catalog was removed in edition v2026.10: see the [CHANGELOG](CHANGELOG.md#removed-listings).
- **MCP server lists:** moved to [Connect a tool with MCP](docs/intermediate/07-mcp.md). The MCP server tables were removed in edition v2026.10: see the [CHANGELOG](CHANGELOG.md#removed-listings).
- **Super Claude and the BMAD method:** removed in edition v2026.10: listings no lesson uses. See the [CHANGELOG](CHANGELOG.md#removed-listings).
- **Updates and deprecations:** removed in edition v2026.10: the guide's summaries of Claude Code releases. See the [CHANGELOG](CHANGELOG.md#removed-changelog-mirror).
- **FAQ:** moved to [FAQ](docs/reference/faq.md), which says where each answer went.
- **References:** moved to [Further learning](docs/reference/further-reading.md).
- **Steal this setup:** moved to [Share your setup with a team](docs/advanced/06-share-your-setup.md).
- **When to use what:** moved to [When to use what](docs/intermediate/README.md#when-to-use-what).

</details>
