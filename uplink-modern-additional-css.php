<?php
/**
 * Plugin Name: Uplink Modern Additional CSS
 * Plugin URI: https://github.com/stphnwlkr/uplink-modern-additional-css
 * Description: Adds CodeMirror to core site-wide, block-type, and individual block Additional CSS fields.
 * Version: 1.0.1
 * Update URI: https://github.com/stphnwlkr/uplink-modern-additional-css
 * Requires at least: 7.2
 * Requires PHP: 8.3
 * Author: Stephen Walker
 * Author URI: https://github.com/stphnwlkr
 * License: GPL-2.0-or-later
 * License URI: https://www.gnu.org/licenses/old-licenses/gpl-2.0.html
 * Text Domain: uplink-modern-additional-css
 *
 * @package UplinkModernAdditionalCSS
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/github-updates.php';

/**
 * Load the enhanced controls on screens where core provides Additional CSS.
 *
 * @param string $hook_suffix Current admin screen hook.
 */
function uma_enqueue_editor_assets( $hook_suffix ) {
	$screen         = get_current_screen();
	$is_post_editor = in_array( $hook_suffix, array( 'post.php', 'post-new.php' ), true ) && $screen && $screen->is_block_editor();

	if ( ( 'site-editor.php' !== $hook_suffix && ! $is_post_editor ) || ! current_user_can( 'edit_css' ) ) {
		return;
	}

	$version = '1.0.1';
	wp_enqueue_style( 'uma-editor', plugins_url( 'editor.css', __FILE__ ), array(), $version );
	wp_enqueue_script( 'uma-editor', plugins_url( 'editor.min.js', __FILE__ ), array( 'wp-block-editor', 'wp-components', 'wp-data', 'wp-element', 'wp-i18n' ), $version, true );
	wp_set_script_translations( 'uma-editor', 'uplink-modern-additional-css' );

	$icons = array(
		'search' => wp_get_icon( 'core-admin/search' ),
		'close'  => wp_get_icon( 'core-admin/close' ),
	);

	wp_add_inline_script(
		'uma-editor',
		'window["uma-editor-icons"] = ' . wp_json_encode( $icons, JSON_HEX_TAG ) . ';',
		'before'
	);
}
add_action( 'admin_enqueue_scripts', 'uma_enqueue_editor_assets' );
