# Design system
Use existing Tailwind tokens and shared React components as source of truth; inspect actual styles before introducing tokens. This document sets defaults for new work, not a mandate to restyle legacy screens.
- Spacing: use a consistent 4px base scale (4, 8, 12, 16, 24, 32). Align related labels and values. Use whitespace before extra borders.
- Typography: clear hierarchy with restrained sizes and weights; tabular numerals for score, points and distance; avoid tiny essential text. Prefer sentence case. Form inputs on mobile should generally be at least 16px.
- Color: semantic team, success, warning, error and neutral roles; contrast at least WCAG AA (4.5:1 normal text, 3:1 large text and essential UI boundaries). Never use color alone.
- Controls: aim for 44x44 CSS px touch targets, including icon controls; accessible name, visible focus and disabled/pending states. Compact visuals may use larger hit areas.
- Layout: support 320px through desktop, safe-area insets, landscape and text zoom. No accidental horizontal overflow; intentionally scroll wide score tables with clear cues.
- Motion: brief, purposeful transitions, generally 120–250ms; respect reduced motion; avoid animating score-entry layout or delaying interaction.
- Icons: consistent stroke and size; use existing icon patterns; label unfamiliar actions. Avoid new dependencies merely for polish.
