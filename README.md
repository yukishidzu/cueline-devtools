# Cueline DevTools

Browser DevTools for [Cueline](https://github.com/yukishidzu/cueline). The first milestone is a Firefox/Chrome extension that discovers Cueline pages through Bridge v1, lists registered tours, previews them, and controls steps without touching page code.

## Current MVP

- Detects `window.__CUELINE_BRIDGE__` on the active tab.
- Shows registered tours, versions, and step counts.
- Starts any registered tour through `previewConfig`.
- Steps backward and forward with `goToStep`.
- Stops the active tour.
- Shows host context, registered actions, icons, protocol version, and core version.
- Polls state while the popup is open.
- Explains how to enable the bridge when a page has none.

The extension only works on pages where Cueline is running with `devtools: true`. Production pages without the bridge stay untouched.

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

This is the first Bridge v1 slice of the planned `cueline-devtools` repository:

- `entrypoints/popup` — current WXT extension popup.
- Future `packages/studio-ui` — shared picker, token tools, YAML editor, selector diagnostics.
- Future Studio features: element picker, multi-target selection, `when` editor, icon eyedropper, YAML/JSON export, diagnostics.

## License

MIT
