# On-course interaction design

For every change to the golfing experience, minimize the taps required to complete common on-course tasks. Put frequent actions within thumb reach, launch the requested tool directly with the current hole and match context, and preserve that context when closing it. Reuse granted permissions and existing readings where possible. Verify the tap path from the hole screen before shipping a change to it.

# Frontend design standards

For every UI/UX change, read `design/principles.md`, `design/design-system.md`, and `design/review-checklist.md`. Use the local `.agents/skills/ferda-ui-review/SKILL.md` review workflow. Consult `design/references.md` for specialist guidance as appropriate. Preserve existing patterns and scoring semantics. Before deployment, run the build and verify rendered screens at relevant mobile and desktop sizes with mock or isolated data. Report any checks not run; do not claim visual verification without inspecting screenshots. If visual tooling is unavailable, obtain approval before deploying affected UI. Do not execute unreviewed third-party skills or installers.
