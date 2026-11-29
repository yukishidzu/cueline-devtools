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

Firefox release builds require signed extensions for permanent installation. For local development, load a temporary build into an existing profile:

```sh
pnpm build:firefox
pnpm exec web-ext run \
  --source-dir .output/firefox-mv3 \
  --firefox-profile "$HOME/.mozilla/firefox/2phv3fyh.default-release" \
  --keep-profile-changes
```

Close the running Firefox instance first; a profile cannot be opened by two processes. The extension stays installed until Firefox exits. Permanent distribution requires signing through AMO or a Developer Edition/Nightly profile with signature enforcement disabled.

## Status

This is the first Bridge v1 slice of the planned `cueline-devtools` repository:

- `apps/extension` — current WXT popup.
- Future `packages/studio-ui` — shared picker, token tools, YAML editor, selector diagnostics.
- Future Studio features: element picker, multi-target selection, `when` editor, icon eyedropper, YAML/JSON export, diagnostics.

## License

MIT
