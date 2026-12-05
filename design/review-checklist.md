# Required UI review before deployment
1. Identify user task, existing patterns, primary action and target viewport. Read design principles and system; consult relevant reference guidance.
2. Implement minimal coherent change. Preserve routing, scoring, data semantics and permissions.
3. Run npm run build. For API changes also run npx tsc -p api --noEmit.
4. Render using mock tournament (VITE_API_URL unset) or isolated test data. Use Playwright when available; never write to live tournament for testing. Capture before/after at 320, 390, 430 and 1280 CSS px, as relevant. Inspect actual screenshots, not just source.
5. Check score entry tap count, thumb reach, long names, ties/wins/losses, unplayed/finished rounds, projected vs earned points, empty/loading/error/offline states, overflow, keyboard/focus, contrast, reduced motion and map gestures where relevant. Verify back/close preserves context.
6. Fix findings and repeat affected checks. Include screenshot links or artifacts, build result, tested paths and remaining limitations in PR. Never claim a check passed if not run.
7. Do not deploy known critical usability, accessibility, scoring or data-integrity regressions. If tooling is unavailable, explicitly disclose missing evidence and obtain approval before deploying affected UI.
