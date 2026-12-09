<?php
/**
 * GitHub release updates.
 *
 * @package UplinkModernAdditionalCSS
 */

defined( 'ABSPATH' ) || exit;

/**
 * Offer the latest stable release through the core plugin updater.
 *
 * @param array|false $update      Existing update data.
 * @param array       $plugin_data Installed plugin headers.
 * @param string      $plugin_file Path relative to the plugin directory.
 * @return array|false
 */
function uma_github_plugin_update( $update, $plugin_data, $plugin_file ) {
	if ( plugin_basename( __DIR__ . '/uplink-modern-additional-css.php' ) !== $plugin_file ) {
		return $update;
	}

	$release = uma_get_github_release();

	if ( ! $release || ! version_compare( $release['version'], $plugin_data['Version'], '>' ) ) {
		return $update;
	}

	return $release;
}
add_filter( 'update_plugins_github.com', 'uma_github_plugin_update', 10, 3 );

/**
 * Cache successful lookups and briefly back off after a failed request.
 *
 * @return array Release metadata.
 */
function uma_get_github_release() {
	$release = get_site_transient( 'uma-github-release' );
	if ( false === $release ) {
		$release = uma_fetch_github_release();
		set_site_transient( 'uma-github-release', $release, $release ? HOUR_IN_SECONDS : 5 * MINUTE_IN_SECONDS );
	}


	return $release;
}

/**
 * Show GitHub release details in the WordPress update modal.
 *
 * @param false|object|array $result Existing plugin details.
 * @param string             $action Type of information requested.
 * @param object             $args   Plugin information request.
 * @return false|object|array
 */
function uma_github_plugin_information( $result, $action, $args ) {
	if ( 'plugin_information' !== $action || 'uplink-modern-additional-css' !== ( $args->slug ?? '' ) ) {
		return $result;
	}

	$release = uma_get_github_release();
	if ( ! $release ) {
		return new WP_Error( 'uma_release_unavailable', __( 'GitHub release details are temporarily unavailable.', 'uplink-modern-additional-css' ) );
	}

	$release_link = sprintf(
		'<p><a href="%s">%s</a></p>',
		esc_url( $release['url'] ),
		esc_html__( 'Read the release notes on GitHub', 'uplink-modern-additional-css' )
	);

	return (object) array(
		'name'          => 'Uplink Modern Additional CSS',
		'slug'          => $release['slug'],
		'version'       => $release['version'],
		'homepage'      => 'https://github.com/stphnwlkr/uplink-modern-additional-css',
		'requires'      => $release['requires'],
		'requires_php'  => $release['requires_php'],
		'tested'        => $release['tested'],
		'download_link' => $release['package'],
		'sections'      => array( 'changelog' => $release_link ),
	);
}
add_filter( 'plugins_api', 'uma_github_plugin_information', 10, 3 );

/**
 * Read stable release metadata and require the installable ZIP asset.
 *
 * @return array Update metadata, or an empty array when unavailable.
 */
function uma_fetch_github_release() {
	$repository = 'stphnwlkr/uplink-modern-additional-css';
	$github_url = 'https://github.com/' . $repository;
	$response   = wp_safe_remote_get(
		'https://api.github.com/repos/' . $repository . '/releases/latest',
		array(
			'timeout'             => 5,
			'limit_response_size' => 128 * 1024,
			'headers'             => array( 'Accept' => 'application/vnd.github+json' ),
		)
	);

	if ( is_wp_error( $response ) || 200 !== wp_remote_retrieve_response_code( $response ) ) {
		return array();
	}

	$release = json_decode( wp_remote_retrieve_body( $response ), true );
	$tag     = $release['tag_name'] ?? '';
	if ( ! empty( $release['draft'] ) || ! empty( $release['prerelease'] ) || ! is_string( $tag ) || ! preg_match( '/\Av([0-9]+\.[0-9]+\.[0-9]+)\z/', $tag, $matches ) ) {
		return array();
	}

	$version = $matches[1];
	$name    = 'uplink-modern-additional-css-' . $version . '.zip';
	$package = $github_url . '/releases/download/' . $tag . '/' . $name;

	foreach ( (array) ( $release['assets'] ?? array() ) as $asset ) {
		if ( $name === ( $asset['name'] ?? '' ) && 'uploaded' === ( $asset['state'] ?? '' ) && $package === ( $asset['browser_download_url'] ?? '' ) ) {
			return array(
				'slug'         => 'uplink-modern-additional-css',
				'version'      => $version,
				'url'          => $github_url . '/releases/tag/' . $tag,
				'package'      => $package,
				'requires'     => '7.2',
				'requires_php' => '8.3',
				'tested'       => '7.2',
			);
		}
	}

	return array();
}
