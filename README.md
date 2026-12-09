# Uplink Modern Additional CSS

CodeMirror 6 for the native WordPress Additional CSS fields. Requires WordPress 7.2 and PHP 8.3 or newer.

- **Site-wide CSS** is under Site Editor → Styles → Additional CSS.
- **Block-type CSS** is under Site Editor → Styles → Blocks & Elements → the block type → Advanced.
- **Individual block CSS** is under the selected block’s inspector → Advanced → Additional CSS.

The editor adds syntax highlighting, code folding, find and replace, completions, snippets, and full-screen editing. The site-wide editor also offers dark mode. WordPress handles saving and controls access with the `edit_css` capability.

Download the installable plugin ZIP from [GitHub Releases](https://github.com/stphnwlkr/uplink-modern-additional-css/releases).

## Install and update

Upload the versioned plugin ZIP under **Plugins → Add Plugin → Upload Plugin**. If you already have 1.0.0, upload 1.0.1 and choose **Replace current with uploaded**.

Starting with 1.0.1, WordPress checks this public GitHub repository for stable releases and offers updates on **Dashboard → Updates** and **Plugins**. Your site needs outbound access to GitHub. Updates use the versioned plugin ZIP attached to each release.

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
