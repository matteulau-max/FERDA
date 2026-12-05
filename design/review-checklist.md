# Required UI review before deployment
1. Identify user task, existing patterns, primary action and target viewport. Read design principles and system; consult relevant reference guidance.
2. Implement minimal coherent change. Preserve routing, scoring, data semantics and permissions.
3. Run npm run build. For API changes also run npx tsc -p api --noEmit.
4. Render using mock tournament (VITE_API_URL unset) or isolated test data. Use Playwright when available; never write to live tournament for testing. Capture before/after at 320, 390, 430 and 1280 CSS px, as relevant. Inspect actual screenshots, not just source.
5. Check score entry tap count, thumb reach, long names, ties/wins/losses, unplayed/finished rounds, projected vs earned points, empty/loading/error/offline states, overflow, keyboard/focus, contrast, reduced motion and map gestures where relevant. Verify back/close preserves context.
6. Fix findings and repeat affected checks. Include screenshot links or artifacts, build result, tested paths and remaining limitations in PR. Never claim a check passed if not run.
7. Do not deploy known critical usability, accessibility, scoring or data-integrity regressions. If tooling is unavailable, explicitly disclose missing evidence and obtain approval before deploying affected UI.

## Automated review
The UI review GitHub Actions workflow builds the app and runs Chromium screenshots and smoke tests at 320, 390, 430 and 1280px. It intercepts tournament requests using repository mock data and blocks external traffic and unrecognized API requests, including score writes. Download the `ferda-ui-review` artifact from the PR checks and inspect the HTML report and screenshots. This is screenshot capture, not a pixel-baseline comparison or automated aesthetic judgment. External maps/fonts, real iOS Safari, auth and live saves need separate isolated verification.
Local: `npm ci`, `npm install --no-save --package-lock=false @playwright/test@1.51.1`, `npx playwright install chromium`, `npx playwright test`, `npx playwright show-report`. Use an isolated checkout with no production credentials.
