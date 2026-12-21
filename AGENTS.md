# AGENTS.md — Mawid | موعد

## UI SDK (standing reference)

This project's UI primitives are built on **UI SDK** (`@ui-sdk/svelte` +
`@ui-sdk/core`, exact `0.1.0-beta.26`, Vercel Labs/shadcn, Apache-2.0, beta):
https://ui-sdk.dev/ is a standing reference — prefer its ready behaviors
(popup, selection, typeahead, focus, drag, virtualizer) over hand-building
interactions, alongside shadcn-svelte and WebMCP.

Before building or changing any UI here:

1. Follow the ui-sdk skill if it is installed
   (`node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` ships with the package).
2. Read `node_modules/@ui-sdk/svelte/docs/llms.txt`, then the component pages
   you use under `node_modules/@ui-sdk/svelte/docs/components/`.
3. To build a new component, also search
   `node_modules/@ui-sdk/svelte/docs/core.md` by heading and read
   `rendering.md` next to it. Don't read compiled `dist/*.js`.

Conventions in this repo:

- App code imports the styled wrappers in `src/lib/components/ui/*`
  (button, input, textarea, label, avatar, select, dialog, tabs, switch),
  which wrap `@ui-sdk/svelte/*` parts and keep Mawid's warm paper/emerald
  light/dark themes. Don't hand-roll `role="dialog" | "tablist" | "switch" |
  "listbox"` etc. — extend a wrapper or add one on the UI SDK part.
- `@import '@ui-sdk/core/layer.css';` stays the first line of `src/app.css`,
  above Tailwind. `@ui-sdk/core/web.css` (optional default look) is
  intentionally not imported; parts are styled with Tailwind classes.
- RTL needs no provider: components read direction from the page. Use logical
  CSS properties (`ps-`/`pe-`, `start-`/`end-`) in wrapper classes.
- Fonts stay local Fontsource (Cairo headings, Tajawal/Inter body); no
  Google Fonts. Hero second line «ركّز على شغلك» is approved copy.
