# Prompts 08, 10 and 11: visual quality, Milestone 5, the working arrangement and the cloud (2026-12-06)

The owner's messages from Milestone 4 to the end of Milestone 5, quoted verbatim. Prompt 09, a correction to the School of Music stops sent in the same stretch of work, has its own file: [09-school-of-music-same-side.md](09-school-of-music-same-side.md).

## After Milestone 4

> run the current progress for me

The AI started the preview build and opened it in the browser at a demo time, so that buses were running.

## Prompt 08: textures, lighting and the next phase

> add textures, clarity, base colors, shaders and proper shadows and lighting to the 3d modeling of the campus. And continue with the next phase of the project

The next phase is Milestone 5 of the master brief ("Implement actual-time day/night lighting. Add passive animations."), with Part 11 (real-time day and night), Part 12 (passive animations) and the top-right items of Part 17 (device clock, campus time, day/night indicator, brightness, settings).

## Prompt 10: the working arrangement

> You may continue the progress until the 5 hour token limit is up. Once it is up you can run it again. Only do this once. So now the token reset at 12.10pm then after the reset you can continue. But once it resets at 17.10 dont continue until i say so

This is about when the AI may work, not about the project. The AI worked until the usage limit, resumed once after the 12:10 reset, and stopped at 17:00, before the 17:10 reset, with the work saved.

## Prompt 11: the project in the cloud

> I also want you to put the project on the cloud so it can run even when this machine is off

The owner then sent a screenshot of a search result about Claude Code cloud sessions, and wrote:

> this is what i mean by on the cloud, Im going to be leaving soon so get to it

and then the repository link:

> [link to the owner's private GitHub repository] this is the github link

The link is left out here because it contains the owner's account name.

What the AI did: it pushed the project to that private repository, with the Milestone 5 work in progress on a branch `milestone-5` (never on `main` before the milestone was finished). It wrote `CLAUDE.md` (the project's rules for any Claude session) and `HANDOFF.md` (the state of the work and the remaining steps), so that a cloud session could carry on. Starting a cloud session from the editor failed, so the AI told the owner that a cloud session has to be started from claude.ai/code.

## The handoff prompt

The owner then pasted this into the session on the computer, not into a cloud session:

> ive connected it to github. Read CLAUDE.md and HANDOFF.md, then finish Milestone 5 by following HANDOFF.md steps 1–13. Work on branch milestone-5 only and push to origin milestone-5. Never push to main. For screenshots run `npx playwright install chromium` and use BROWSER_CHANNEL=bundled. Report what was built, what was checked and the open questions. Do not continue after the 17:10 usage reset on 6 Dec until I say so.

The AI followed the steps on this computer until 17:00, pushed a work-in-progress commit to `milestone-5`, reported, and stopped. The `BROWSER_CHANNEL=bundled` option was added to `tools/screenshot.mjs` for machines without Edge.

## Answers to the AI's questions

In its report the AI asked where the campus flagpoles are (default: no flags) and noted that the four Prompt 07 bus settings still used its defaults. At 17:21 the owner replied:

> 1.leave the flag poles for now
> 2. sure

The AI read "sure" as accepting the four defaults (decision D20). The AI did not take the answers as permission to continue, and asked. The owner replied:

> continue

and, while the AI was working:

> I need you to continue till you finish

## How the AI read Prompt 08

- **"Textures, clarity, base colors, shaders":** procedural textures (grass, asphalt with centre lines, paving, roof gravel, pitch stripes, rippling water), facades with a window style for each kind of building, lit windows at night, and neutral tone mapping so the pastel base colours stay true. No image files of the real campus are used.
- **"Proper shadows and lighting":** one shadow-casting light that follows the real sun (or the moon at night), soft-edged shadows that stay sharp at every zoom, and sky and fill light that change with the sun's height.
- **"Continue with the next phase":** Milestone 5. Waving flags (Part 12) were left out: no source gives the flagpole positions, and the owner later said to leave them for now.
