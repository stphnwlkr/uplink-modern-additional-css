=== Uplink Modern Additional CSS ===
Contributors: stphnwlkr
Tags: css, additional css, code editor, site editor, block editor
Requires at least: 7.2
Tested up to: 7.2
Requires PHP: 8.3
Stable tag: 1.0.1
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/old-licenses/gpl-2.0.html

Adds syntax highlighting, autocomplete, and full-screen editing to WordPress Additional CSS.

== Description ==

Uplink Modern Additional CSS adds CodeMirror 6 to the native WordPress Additional CSS fields. WordPress continues to save the CSS in its existing Global Styles or block data.

* Edit site-wide CSS from the Site Editor under Styles.
* Edit block-type CSS from Styles, then Blocks & Elements and Advanced.
* Edit one block's CSS from the Block inspector under Advanced.
* Use line numbers, code folding, find and replace, and full-screen editing.
* Complete CSS properties, values, and available custom properties. Use Tab to accept property suggestions and navigate snippet arguments.
* Switch between light and dark mode in the site-wide editor.

The editor loads in WordPress admin. Access follows the WordPress edit_css capability.

== Installation ==

1. Upload the installable ZIP through Plugins > Add Plugin > Upload Plugin.
2. Activate Uplink Modern Additional CSS.
3. Open a supported Additional CSS field in the Site Editor or the block editor.

== Changelog ==

= 1.0.1 =
* Add GitHub release updates to the WordPress admin.

= 1.0.0 =
* Initial public release.

== Development ==

The JavaScript source and dependency lockfile are included in the source directory. Run npm ci and npm run build from that directory to rebuild editor.min.js. Third-party license notices are in licenses.
