# Cueline DevTools

Browser DevTools and Studio for [Cueline](https://github.com/yukishidzu/cueline). The extension discovers Cueline pages through Bridge v1, inspects registered tours, and provides a full config editor with live preview, element picking, tokens, diagnostics, and YAML/JSON import/export.

## Extension popup

- Detects `window.__CUELINE_BRIDGE__` on the active tab.
- Shows registered tours, versions, and step counts.
- Starts any registered tour through `previewConfig`.
- Steps backward and forward with `goToStep`.
- Stops the active tour.
- Shows host context, registered actions, icons, protocol version, and core version.
- Polls state while the popup is open.
- Explains how to enable the bridge when a page has none.

The extension requests access to HTTP(S) pages so the Studio can inspect the selected tab. It only talks to `window.__CUELINE_BRIDGE__`; pages without Cueline stay untouched.

## Studio

- Edit every tour field: id, version, mode, route, locale, labels, and cascading defaults.
- Edit steps: id, `since`, title, body, target/single/multi target, primary target, per-target padding/radius, media, step overrides, and `when` conditions.
- Pick elements from the live page with the selector-priority picker (`data-cueline` → `data-testid` → unique id → aria-label → structural path).
- Insert every supported token: `{{btn}}`, `{{kbd}}`, `{{badge}}`, `{{link}}`, `{{icon}}`, `{{icon-of}}`, `{{el}}`, and inline code.
- Live preview through `previewConfig`, step navigation, stop, and bridge state polling.
- Full-text selector diagnostics with match counts.
- YAML/JSON import and export, schema checks, autosave per target tab, and drafts restored on reopen.
- Every runtime option is exposed: placement, padding, radius, animation, backdrop, missing target, wait, interaction, overlap, floating, floatingPosition, and draggable.

The Studio runs in a normal extension tab. Open it from the popup with **Open Studio**. The extension requests HTTP(S) host access so the Studio can inspect the selected tab; it only calls `window.__CUELINE_BRIDGE__`.

## Requirements

- Node.js 20.19+
- pnpm 10+
- Firefox 128+ or Chromium 116+ for MV3
- A Cueline page with `createCueline({ devtools: true })`

## Development

```sh
pnpm install
pnpm dev:firefox
```

For Chromium:

```sh
pnpm dev
```

WXT opens a browser with the extension loaded. The popup is available from the toolbar.

## Build

```sh
pnpm build:firefox   # .output/firefox-mv3
pnpm build           # .output/chrome-mv3
pnpm zip:firefox     # distributable zip
```

## Temporary Firefox install

Firefox release builds require signed extensions for permanent installation. For local development, load a temporary build into the running browser:

1. `pnpm build:firefox`
2. Open `about:debugging#/runtime/this-firefox`.
3. Choose **Load Temporary Add-on** and select `.output/firefox-mv3/manifest.json`.

The extension stays installed until Firefox exits and can be pinned from the extensions menu. `web-ext run` also works, but with a **named non-default profile**; it intentionally refuses `--keep-profile-changes` on the default profile and otherwise runs a copy.

Permanent distribution requires signing through AMO or a Developer Edition/Nightly profile with signature enforcement disabled.

## Status

Current repository layout:

- `entrypoints/popup` — Bridge inspector and Studio launcher.
- `entrypoints/studio` — full visual Studio.
- `entrypoints/studio` — full visual Studio.
- Future `packages/studio-ui` — extract the shared Studio UI for the extension and the optional in-page devtools package.

## License

MIT
