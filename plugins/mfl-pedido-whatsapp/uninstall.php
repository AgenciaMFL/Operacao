<?php
/**
 * Remove os dados do plugin ao excluí-lo pelo painel.
 * Pedidos e o status deles continuam no WooCommerce.
 */

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

delete_option( 'mfl_pw_buscas_sem_resultado' );
delete_option( 'woocommerce_mfl_whatsapp_settings' );

// Consulta de estoque na API do Uniplus (inclui a chave guardada).
wp_clear_scheduled_hook( 'mfl_pw_uniplus_api_cron' );
delete_option( 'mfl_pw_uniplus_api' );
delete_option( 'mfl_pw_uniplus_api_estado' );
delete_option( 'mfl_pw_uniplus_api_log' );
delete_option( 'mfl_pw_uniplus_api_ip' );
delete_transient( 'mfl_pw_uniplus_api_token' );
delete_transient( 'mfl_pw_uniplus_api_servidor' );
