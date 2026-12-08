# Uplink Modern Additional CSS

CodeMirror 6 for the native WordPress Additional CSS fields. Requires WordPress 7.2 and PHP 8.3 or newer.

- **Site-wide CSS** is under Site Editor → Styles → Additional CSS.
- **Block-type CSS** is under Site Editor → Styles → Blocks & Elements → the block type → Advanced.
- **Individual block CSS** is under the selected block’s inspector → Advanced → Additional CSS.

The editor adds syntax highlighting, code folding, find and replace, completions, snippets, and full-screen editing. The site-wide editor also offers dark mode. WordPress handles saving and controls access with the `edit_css` capability.

Install the plugin ZIP from [GitHub Releases](https://github.com/stphnwlkr/uplink-modern-additional-css/releases).

## Build

With Node.js and npm installed, run the following in the repository.

```sh
npm ci --prefix source
npm run build --prefix source
```

Run [PressShip](https://pressship.org/docs/getting-started) from the repository root to check the readme and run WordPress Plugin Check.

```sh
npx pressship verify .
```
