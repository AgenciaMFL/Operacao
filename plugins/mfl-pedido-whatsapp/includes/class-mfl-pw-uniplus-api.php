<?php
/**
 * Consulta de estoque na API do Uniplus (site → Uniplus).
 *
 * Caminho alternativo à integração WooCommerce do Uniplus (que tem 7.766 produtos
 * na fila e não chega aos produtos do site). Aqui o SITE pergunta ao Uniplus o saldo
 * de cada produto que tem SKU (= Código do Uniplus), a cada 15 minutos:
 *
 *   1. token: POST {servidor}/oauth/token (Basic base64("conta:chave"),
 *      grant_type=client_credentials, scope=public-api), guardado por ~55 min;
 *   2. saldo: GET {servidor}/public-api/v2/saldo-estoque?produto={SKU}[&filial={filial}];
 *   3. aplica: liga o controle de estoque e grava a quantidade. Com "ocultar fora de
 *      estoque" ligado no Woo, quem zerou some do site e volta quando o saldo voltar.
 *
 * Modos: Desligado / Simular (só registra o que faria) / Aplicar.
 * Freio: se TODOS os produtos consultados numa passada vierem com saldo 0, nada é
 * aplicado (sinal de filial errada ou resposta estranha).
 *
 * A chave fica só no banco do WordPress (opção sem autoload), nunca no repositório.
 * A API do Uniplus exige IP fixo liberado: a tela mostra o IP de saída do servidor.
 *
 * Tela: WooCommerce → Uniplus API.
 */

defined( 'ABSPATH' ) || exit;

class MFL_PW_Uniplus_API {

	const OPTION_CONFIG = 'mfl_pw_uniplus_api';
	const OPTION_STATE  = 'mfl_pw_uniplus_api_estado';
	const OPTION_LOG    = 'mfl_pw_uniplus_api_log';
	const T_TOKEN       = 'mfl_pw_uniplus_api_token';
	const T_SERVIDOR    = 'mfl_pw_uniplus_api_servidor';
	const T_LOCK        = 'mfl_pw_uniplus_api_lock';
	const CRON_HOOK     = 'mfl_pw_uniplus_api_cron';
	const CRON_SCHEDULE = 'mfl_pw_15min';
	const ROTEADOR      = 'https://server-portal.intelidata.inf.br/roteador/endereco-servidor/';
	const MAX_LOG       = 200;
	const ORCAMENTO_SEG = 25; // tempo máximo de uma passada.

	/** Mensagens da última execução manual (mostradas na tela). */
	private static $avisos = array();

	public static function init() {
		add_filter( 'cron_schedules', array( __CLASS__, 'cron_schedules' ) );
		add_action( self::CRON_HOOK, array( __CLASS__, 'cron' ) );
		add_action( 'init', array( __CLASS__, 'garantir_agenda' ) );
		add_action( 'admin_menu', array( __CLASS__, 'admin_menu' ), 20 );
		add_action( 'admin_post_mfl_pw_uniplus_api', array( __CLASS__, 'admin_post' ) );
	}

	/* ------------------------------------------------------------------ */
	/* Configuração                                                        */
	/* ------------------------------------------------------------------ */

	public static function config() {
		$c = get_option( self::OPTION_CONFIG, array() );
		return wp_parse_args(
			is_array( $c ) ? $c : array(),
			array(
				'modo'      => 'off', // off | simular | aplicar
				'servidor'  => '',
				'conta'     => '',
				'chave'     => '',
				'codigo'    => '', // "Código de autorização" pronto (alternativa a conta + chave).
				'filial'    => '',
				'lote'      => 30,
				'sku_teste' => '15685', // BLOCO APARAS.
				'forcar_v4' => 1,       // falar com o Uniplus sempre por IPv4 (whitelist costuma ser v4).
			)
		);
	}

	private static function salvar_config( array $c ) {
		update_option( self::OPTION_CONFIG, $c, false );
	}

	private static function codigo_autorizacao( array $c ) {
		if ( '' !== $c['codigo'] ) {
			return $c['codigo'];
		}
		if ( '' === $c['conta'] || '' === $c['chave'] ) {
			return '';
		}
		return base64_encode( $c['conta'] . ':' . $c['chave'] ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions
	}

	/* ------------------------------------------------------------------ */
	/* Agenda (WP-Cron)                                                    */
	/* ------------------------------------------------------------------ */

	public static function cron_schedules( $s ) {
		$s[ self::CRON_SCHEDULE ] = array(
			'interval' => 15 * MINUTE_IN_SECONDS,
			'display'  => 'A cada 15 minutos (MFL)',
		);
		return $s;
	}

	public static function garantir_agenda() {
		// Só no painel e no cron, para não pesar nas visitas (a config não tem autoload).
		if ( ! is_admin() && ! wp_doing_cron() ) {
			return;
		}
		$ligado = 'off' !== self::config()['modo'];
		$prox   = wp_next_scheduled( self::CRON_HOOK );
		if ( $ligado && ! $prox ) {
			wp_schedule_event( time() + MINUTE_IN_SECONDS, self::CRON_SCHEDULE, self::CRON_HOOK );
		} elseif ( ! $ligado && $prox ) {
			wp_clear_scheduled_hook( self::CRON_HOOK );
		}
	}

	public static function cron() {
		$modo = self::config()['modo'];
		if ( 'off' === $modo ) {
			return;
		}
		self::rodar( $modo );
	}

	/* ------------------------------------------------------------------ */
	/* Comunicação com o Uniplus                                           */
	/* ------------------------------------------------------------------ */

	/**
	 * Endereço do servidor do Uniplus: o informado na tela ou o do roteador da Intelidata.
	 *
	 * @return string|WP_Error
	 */
	/**
	 * Chamada ao Uniplus respeitando "Forçar IPv4": se ligado, o site sai sempre pelo
	 * IPv4 (que é o endereço que o TI costuma liberar na whitelist do ERP).
	 */
	private static function req( $method, $url, array $args ) {
		if ( empty( self::config()['forcar_v4'] ) ) {
			return 'post' === $method ? wp_remote_post( $url, $args ) : wp_remote_get( $url, $args );
		}
		return 'post' === $method ? self::http_ipv4_post( $url, $args ) : self::http_ipv4( $url, $args );
	}

	private static function http_ipv4( $url, array $args ) {
		return self::com_ipv4( fn() => wp_remote_get( $url, $args ) );
	}

	private static function http_ipv4_post( $url, array $args ) {
		return self::com_ipv4( fn() => wp_remote_post( $url, $args ) );
	}

	/** Força CURLOPT_IPRESOLVE = V4 só durante a requisição passada. */
	private static function com_ipv4( callable $fn ) {
		if ( ! defined( 'CURL_IPRESOLVE_V4' ) ) {
			return $fn(); // sem extensão curl: não dá para forçar; segue normal.
		}
		$cb = function ( $handle ) {
			curl_setopt( $handle, CURLOPT_IPRESOLVE, CURL_IPRESOLVE_V4 );
		};
		add_action( 'http_api_curl', $cb );
		try {
			return $fn();
		} finally {
			remove_action( 'http_api_curl', $cb );
		}
	}

	private static function servidor() {
		$c = self::config();
		if ( '' !== $c['servidor'] ) {
			return untrailingslashit( $c['servidor'] );
		}
		if ( '' === $c['conta'] ) {
			return new WP_Error( 'sem_servidor', 'Informe o endereço do servidor ou a conta.' );
		}
		$cache = get_transient( self::T_SERVIDOR );
		if ( $cache ) {
			return $cache;
		}
		$r = wp_remote_get( self::ROTEADOR . rawurlencode( $c['conta'] ), array( 'timeout' => 10 ) );
		if ( is_wp_error( $r ) ) {
			return new WP_Error( 'roteador', 'Roteador do Uniplus não respondeu: ' . $r->get_error_message() );
		}
		$body = trim( (string) wp_remote_retrieve_body( $r ) );
		$url  = self::achar_url( $body );
		if ( ! $url ) {
			return new WP_Error( 'roteador', 'Roteador respondeu ' . wp_remote_retrieve_response_code( $r ) . ' sem endereço: ' . self::curto( $body ) );
		}
		$url = untrailingslashit( $url );
		set_transient( self::T_SERVIDOR, $url, 12 * HOUR_IN_SECONDS );
		return $url;
	}

	/** Acha a primeira URL http(s) numa resposta em texto ou JSON. */
	private static function achar_url( $body ) {
		$json = json_decode( $body, true );
		if ( is_string( $json ) ) {
			$body = $json;
		} elseif ( is_array( $json ) ) {
			$achou = '';
			array_walk_recursive(
				$json,
				function ( $v ) use ( &$achou ) {
					if ( ! $achou && is_string( $v ) && preg_match( '#^https?://#i', $v ) ) {
						$achou = $v;
					}
				}
			);
			return $achou;
		}
		$body = trim( $body, " \t\n\r\"" );
		return preg_match( '#^https?://\S+$#i', $body ) ? $body : '';
	}

	/**
	 * @return string|WP_Error
	 */
	private static function token( $renovar = false ) {
		if ( ! $renovar ) {
			$t = get_transient( self::T_TOKEN );
			if ( $t ) {
				return $t;
			}
		}
		$codigo = self::codigo_autorizacao( self::config() );
		if ( '' === $codigo ) {
			return new WP_Error( 'sem_chave', 'Conta e chave de acesso não configuradas.' );
		}
		$base = self::servidor();
		if ( is_wp_error( $base ) ) {
			return $base;
		}
		$r = self::req(
			'post',
			$base . '/oauth/token',
			array(
				'timeout' => 15,
				'headers' => array(
					'Authorization' => 'Basic ' . $codigo,
					'Content-Type'  => 'application/x-www-form-urlencoded',
				),
				'body'    => 'grant_type=client_credentials&scope=public-api',
			)
		);
		if ( is_wp_error( $r ) ) {
			return new WP_Error( 'token', 'Sem resposta do Uniplus ao pedir o token: ' . $r->get_error_message() );
		}
		$status = (int) wp_remote_retrieve_response_code( $r );
		$body   = (string) wp_remote_retrieve_body( $r );
		$json   = json_decode( $body, true );
		if ( 200 !== $status || empty( $json['access_token'] ) ) {
			return new WP_Error( 'token', "Token recusado (HTTP $status): " . self::curto( $body ) . self::dica_status( $status ) );
		}
		$validade = isset( $json['expires_in'] ) ? (int) $json['expires_in'] : 3599;
		set_transient( self::T_TOKEN, $json['access_token'], max( 60, $validade - 300 ) );
		return $json['access_token'];
	}

	/**
	 * GET autenticado na public-api, renovando o token uma vez se vier 401.
	 *
	 * @return array|WP_Error ['status' => int, 'body' => string, 'json' => mixed]
	 */
	private static function get( $caminho, array $query ) {
		$base = self::servidor();
		if ( is_wp_error( $base ) ) {
			return $base;
		}
		$url = add_query_arg( array_map( 'rawurlencode', $query ), $base . $caminho );
		foreach ( array( false, true ) as $renovar ) {
			$token = self::token( $renovar );
			if ( is_wp_error( $token ) ) {
				return $token;
			}
			$r = self::req(
				'get',
				$url,
				array(
					'timeout' => 10,
					'headers' => array(
						'Authorization' => 'Bearer ' . $token,
						'Accept'        => 'application/json',
					),
				)
			);
			if ( is_wp_error( $r ) ) {
				return new WP_Error( 'rede', $r->get_error_message() );
			}
			$status = (int) wp_remote_retrieve_response_code( $r );
			if ( 401 === $status && ! $renovar ) {
				delete_transient( self::T_TOKEN );
				continue;
			}
			$body = (string) wp_remote_retrieve_body( $r );
			return array(
				'status' => $status,
				'body'   => $body,
				'json'   => json_decode( $body, true ),
			);
		}
		return new WP_Error( 'token', 'Token recusado.' );
	}

	/**
	 * Saldo de um código no Uniplus.
	 *
	 * @return array ['ok' => bool, 'qtd' => float|null, 'msg' => string, 'bruto' => string, 'rede' => bool]
	 */
	public static function saldo( $sku ) {
		$c     = self::config();
		$query = array( 'produto' => $sku );
		if ( '' !== $c['filial'] ) {
			$query['filial'] = $c['filial'];
		}
		$r = self::get( '/public-api/v2/saldo-estoque', $query );
		if ( is_wp_error( $r ) ) {
			return array(
				'ok'    => false,
				'qtd'   => null,
				'msg'   => $r->get_error_message(),
				'bruto' => '',
				'rede'  => true,
			);
		}
		$res = array(
			'ok'    => false,
			'qtd'   => null,
			'msg'   => '',
			'bruto' => self::curto( $r['body'], 600 ),
			'rede'  => false,
		);
		if ( 200 !== $r['status'] ) {
			$res['msg']  = 'HTTP ' . $r['status'] . self::dica_status( $r['status'] );
			$res['rede'] = $r['status'] >= 500 || 403 === $r['status'];
			return $res;
		}

		$linhas = self::linhas( $r['json'] );
		$soma   = 0.0;
		$achou  = 0;
		foreach ( $linhas as $l ) {
			if ( isset( $l['produto'] ) && (string) $l['produto'] !== (string) $sku ) {
				continue;
			}
			if ( '' !== $c['filial'] && isset( $l['filial'] ) && (string) $l['filial'] !== (string) $c['filial'] ) {
				continue;
			}
			$q = $l['quantidade'] ?? ( $l['saldo'] ?? null );
			if ( ! is_numeric( $q ) ) {
				continue;
			}
			$soma += (float) $q;
			++$achou;
		}
		if ( ! $achou ) {
			$res['msg'] = 'Sem saldo na resposta (código não existe no Uniplus ou formato inesperado).';
			return $res;
		}
		$res['ok']  = true;
		$res['qtd'] = $soma;
		$res['msg'] = $achou > 1 ? "soma de $achou registros" : '';
		return $res;
	}

	/** Normaliza a resposta em uma lista de registros de saldo. */
	private static function linhas( $json ) {
		if ( ! is_array( $json ) ) {
			return array();
		}
		foreach ( array( 'saldoEstoque', 'saldosEstoque', 'content', 'data', 'items' ) as $k ) {
			if ( isset( $json[ $k ] ) && is_array( $json[ $k ] ) ) {
				return self::linhas( $json[ $k ] );
			}
		}
		if ( isset( $json['quantidade'] ) || isset( $json['saldo'] ) ) {
			return array( $json );
		}
		return array_values( array_filter( $json, 'is_array' ) );
	}

	/* ------------------------------------------------------------------ */
	/* Passada de sincronização                                            */
	/* ------------------------------------------------------------------ */

	/** IDs dos produtos simples com SKU (publicados, privados e rascunhos). */
	private static function produtos() {
		$ids = wc_get_products(
			array(
				'type'    => 'simple',
				'status'  => array( 'publish', 'private', 'draft', 'pending' ),
				'limit'   => -1,
				'return'  => 'ids',
				'orderby' => 'ID',
				'order'   => 'ASC',
			)
		);
		return array_values(
			array_filter(
				$ids,
				function ( $id ) {
					return '' !== trim( (string) get_post_meta( $id, '_sku', true ) );
				}
			)
		);
	}

	/**
	 * Consulta um lote de produtos (em rodízio) e aplica ou simula.
	 *
	 * @param string $modo simular | aplicar
	 */
	public static function rodar( $modo ) {
		if ( get_transient( self::T_LOCK ) ) {
			self::aviso( 'Outra passada ainda está rodando.' );
			return;
		}
		set_transient( self::T_LOCK, 1, 5 * MINUTE_IN_SECONDS );

		$c      = self::config();
		$estado = get_option( self::OPTION_STATE, array() );
		$estado = is_array( $estado ) ? $estado : array();
		$ids    = self::produtos();
		$total  = count( $ids );
		$lote   = max( 1, min( 200, (int) $c['lote'] ) );
		$cursor = isset( $estado['cursor'] ) ? (int) $estado['cursor'] : 0;
		if ( $cursor >= $total ) {
			$cursor = 0;
		}
		$inicio  = microtime( true );
		$mudar   = array(); // id => qtd
		$cont    = array(
			'consultados' => 0,
			'achados'     => 0,
			'zerados'     => 0,
			'mudancas'    => 0,
			'sem_codigo'  => 0,
			'erros'       => 0,
		);
		$falhas_seguidas = 0;
		$abortou         = '';
		$amostra         = '';

		for ( $i = 0; $i < min( $lote, $total ); $i++ ) {
			if ( microtime( true ) - $inicio > self::ORCAMENTO_SEG ) {
				break;
			}
			$id      = $ids[ ( $cursor + $i ) % $total ];
			$product = wc_get_product( $id );
			if ( ! $product ) {
				continue;
			}
			$sku = trim( (string) $product->get_sku() );
			$s   = self::saldo( $sku );
			++$cont['consultados'];
			if ( '' === $amostra && '' !== $s['bruto'] ) {
				$amostra = $sku . ' → ' . $s['bruto'];
			}

			if ( ! $s['ok'] ) {
				if ( $s['rede'] ) {
					++$cont['erros'];
					++$falhas_seguidas;
					self::log( $modo, $sku, $id, 'erro', $s['msg'] );
					if ( $falhas_seguidas >= 3 ) {
						$abortou = '3 erros seguidos: passada interrompida. Último: ' . $s['msg'];
						break;
					}
				} else {
					++$cont['sem_codigo'];
					self::log( $modo, $sku, $id, 'não achado', $s['msg'] );
				}
				continue;
			}
			$falhas_seguidas = 0;
			++$cont['achados'];

			$qtd = max( 0, (int) floor( $s['qtd'] ) );
			if ( 0 === $qtd ) {
				++$cont['zerados'];
			}
			$atual_gerencia = $product->get_manage_stock();
			$atual_qtd      = $atual_gerencia ? (int) $product->get_stock_quantity() : null;
			if ( $atual_gerencia && $atual_qtd === $qtd ) {
				continue;
			}
			$mudar[ $id ] = $qtd;
			++$cont['mudancas'];
			$antes = $atual_gerencia ? (string) $atual_qtd : 'sem controle (' . $product->get_stock_status() . ')';
			self::log( $modo, $sku, $id, 'simular' === $modo ? 'mudaria' : 'mudou', "estoque $antes → $qtd" . ( $s['msg'] ? " ({$s['msg']})" : '' ) );
		}

		// Freio: tudo zerado numa passada com 5+ produtos achados = algo errado.
		if ( ! $abortou && $cont['achados'] >= 5 && $cont['zerados'] === $cont['achados'] ) {
			$abortou = 'Freio: todos os ' . $cont['achados'] . ' produtos vieram com saldo 0. Nada foi aplicado (confira a filial).';
		}

		if ( 'aplicar' === $modo && ! $abortou ) {
			foreach ( $mudar as $id => $qtd ) {
				$p = wc_get_product( $id );
				if ( ! $p ) {
					continue;
				}
				$p->set_manage_stock( true );
				$p->set_stock_quantity( $qtd );
				$p->save();
				update_post_meta( $id, '_mfl_uniplus_api_ultimo', time() );
			}
		}
		if ( $abortou ) {
			self::log( $modo, '', 0, 'interrompido', $abortou );
		}

		$estado = array(
			'cursor'   => $total ? ( $cursor + $cont['consultados'] ) % $total : 0,
			'quando'   => time(),
			'modo'     => $modo,
			'total'    => $total,
			'segundos' => round( microtime( true ) - $inicio, 1 ),
			'cont'     => $cont,
			'abortou'  => $abortou,
			'amostra'  => $amostra,
		);
		update_option( self::OPTION_STATE, $estado, false );
		self::flush_log();
		delete_transient( self::T_LOCK );

		self::aviso(
			sprintf(
				'Passada (%s): %d consultados de %d, %d achados, %d %s, %d não achados, %d erros, em %ss.%s',
				'aplicar' === $modo ? 'aplicando' : 'simulação',
				$cont['consultados'],
				$total,
				$cont['achados'],
				$cont['mudancas'],
				'aplicar' === $modo && ! $abortou ? 'alterados' : 'mudariam',
				$cont['sem_codigo'],
				$cont['erros'],
				$estado['segundos'],
				$abortou ? ' ' . $abortou : ''
			)
		);
	}

	/* ------------------------------------------------------------------ */
	/* Registro                                                            */
	/* ------------------------------------------------------------------ */

	private static $buffer = array();

	private static function log( $modo, $sku, $id, $acao, $detalhe ) {
		self::$buffer[] = array(
			't'    => time(),
			'modo' => $modo,
			'sku'  => (string) $sku,
			'id'   => (int) $id,
			'acao' => $acao,
			'det'  => self::curto( $detalhe, 300 ),
		);
	}

	private static function flush_log() {
		if ( ! self::$buffer ) {
			return;
		}
		$log = get_option( self::OPTION_LOG, array() );
		$log = array_merge( is_array( $log ) ? $log : array(), self::$buffer );
		if ( count( $log ) > self::MAX_LOG ) {
			$log = array_slice( $log, -self::MAX_LOG );
		}
		update_option( self::OPTION_LOG, $log, false );
		self::$buffer = array();
	}

	private static function aviso( $msg ) {
		self::$avisos[] = $msg;
	}

	private static function curto( $s, $max = 200 ) {
		$s = trim( preg_replace( '/\s+/', ' ', (string) $s ) );
		return mb_strlen( $s ) > $max ? mb_substr( $s, 0, $max ) . '…' : $s;
	}

	private static function dica_status( $status ) {
		switch ( (int) $status ) {
			case 401:
				return ' (conta ou chave inválida)';
			case 403:
				return ' (acesso negado: provavelmente o IP do site ainda não está liberado no Uniplus)';
			case 404:
				return ' (endereço não encontrado: confira o servidor)';
			case 422:
				return ' (o Uniplus recusou a consulta)';
		}
		return '';
	}

	/* ------------------------------------------------------------------ */
	/* IP de saída                                                         */
	/* ------------------------------------------------------------------ */

	/**
	 * IP público pelo qual o servidor do site sai para a internet (o que o Uniplus vê).
	 *
	 * Separa IPv4 e IPv6 (o mesmo servidor costuma ter os dois) e descobre qual família
	 * o servidor usa por padrão. Só considera "mais de um IP de saída" se houver dois
	 * endereços diferentes da MESMA família (sinal de balanceamento), nunca v4 vs v6.
	 *
	 * @return array ['v4'=>string[], 'v6'=>string[], 'padrao'=>string, 'padrao_fam'=>'v4'|'v6'|'']
	 */
	private static function ip_saida() {
		$grupos = array(
			'v4'     => array( 'https://ipv4.icanhazip.com', 'https://api.ipify.org' ),
			'v6'     => array( 'https://ipv6.icanhazip.com', 'https://api6.ipify.org' ),
			'padrao' => array( 'https://icanhazip.com', 'https://ifconfig.me/ip' ),
		);
		$res = array( 'v4' => array(), 'v6' => array(), 'padrao' => '', 'padrao_fam' => '' );
		foreach ( $grupos as $fam => $urls ) {
			foreach ( $urls as $url ) {
				$forca_v4 = ( 'v4' === $fam );
				$r = $forca_v4
					? self::http_ipv4( $url, array( 'timeout' => 8, 'user-agent' => 'curl/8' ) )
					: wp_remote_get( $url, array( 'timeout' => 8, 'user-agent' => 'curl/8' ) );
				if ( is_wp_error( $r ) ) {
					continue;
				}
				$ip = trim( (string) wp_remote_retrieve_body( $r ) );
				if ( ! filter_var( $ip, FILTER_VALIDATE_IP ) ) {
					continue;
				}
				$ip_fam = filter_var( $ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6 ) ? 'v6' : 'v4';
				if ( 'padrao' === $fam ) {
					$res['padrao']     = $ip;
					$res['padrao_fam'] = $ip_fam;
				} elseif ( $ip_fam === $fam && ! in_array( $ip, $res[ $fam ], true ) ) {
					$res[ $fam ][] = $ip;
				}
				break; // uma fonte por grupo basta.
			}
		}
		// Completa v4/v6 com o que o "padrão" revelou, se ainda não visto.
		if ( '' !== $res['padrao'] && $res['padrao_fam'] && ! in_array( $res['padrao'], $res[ $res['padrao_fam'] ], true ) ) {
			$res[ $res['padrao_fam'] ][] = $res['padrao'];
		}
		return $res;
	}

	/** Verdade se houver dois IPs diferentes da mesma família (possível balanceamento). */
	private static function multiplos_ips( array $ips ) {
		$v4 = isset( $ips['v4'] ) && is_array( $ips['v4'] ) ? $ips['v4'] : array();
		$v6 = isset( $ips['v6'] ) && is_array( $ips['v6'] ) ? $ips['v6'] : array();
		return count( $v4 ) > 1 || count( $v6 ) > 1;
	}

	/* ------------------------------------------------------------------ */
	/* Tela                                                                */
	/* ------------------------------------------------------------------ */

	public static function admin_menu() {
		add_submenu_page( 'woocommerce', 'Uniplus API', 'Uniplus API', 'manage_woocommerce', 'mfl-pw-uniplus-api', array( __CLASS__, 'admin_page' ) );
	}

	public static function admin_post() {
		if ( ! current_user_can( 'manage_woocommerce' ) ) {
			wp_die( 'Sem permissão.' );
		}
		check_admin_referer( 'mfl_pw_uniplus_api' );
		$acao = sanitize_key( wp_unslash( $_POST['acao'] ?? '' ) );
		$c    = self::config();

		if ( 'salvar' === $acao ) {
			$modo = sanitize_key( wp_unslash( $_POST['modo'] ?? 'off' ) );
			$antes_servidor = $c['servidor'] . '|' . $c['conta'];

			$c['modo']      = in_array( $modo, array( 'off', 'simular', 'aplicar' ), true ) ? $modo : 'off';
			$c['servidor']  = esc_url_raw( trim( wp_unslash( $_POST['servidor'] ?? '' ) ) );
			$c['conta']     = sanitize_text_field( wp_unslash( $_POST['conta'] ?? '' ) );
			$c['filial']    = sanitize_text_field( wp_unslash( $_POST['filial'] ?? '' ) );
			$c['lote']      = max( 1, min( 200, absint( $_POST['lote'] ?? 30 ) ) );
			$c['sku_teste'] = sanitize_text_field( wp_unslash( $_POST['sku_teste'] ?? '' ) );
			$c['forcar_v4'] = empty( $_POST['forcar_v4'] ) ? 0 : 1;

			// Segredos: campo vazio mantém o que está salvo.
			$chave  = trim( (string) wp_unslash( $_POST['chave'] ?? '' ) );
			$codigo = trim( (string) wp_unslash( $_POST['codigo'] ?? '' ) );
			if ( '' !== $chave ) {
				$c['chave'] = $chave;
			}
			if ( '' !== $codigo ) {
				$c['codigo'] = preg_replace( '/^Basic\s+/i', '', $codigo );
			}
			if ( ! empty( $_POST['apagar_chave'] ) ) {
				$c['chave']  = '';
				$c['codigo'] = '';
			}
			self::salvar_config( $c );
			delete_transient( self::T_TOKEN );
			if ( $antes_servidor !== $c['servidor'] . '|' . $c['conta'] ) {
				delete_transient( self::T_SERVIDOR );
			}
			self::garantir_agenda();
			$msg = 'Configuração salva.';
		} elseif ( 'testar' === $acao ) {
			delete_transient( self::T_TOKEN );
			$linhas = array();
			$base   = self::servidor();
			$linhas[] = is_wp_error( $base ) ? 'Servidor: ' . $base->get_error_message() : 'Servidor: ' . $base;
			if ( ! is_wp_error( $base ) ) {
				$t        = self::token( true );
				$linhas[] = is_wp_error( $t ) ? 'Token: ' . $t->get_error_message() : 'Token: OK';
				if ( ! is_wp_error( $t ) && '' !== $c['sku_teste'] ) {
					$s        = self::saldo( $c['sku_teste'] );
					$linhas[] = 'Saldo do código ' . $c['sku_teste'] . ': ' . ( $s['ok'] ? $s['qtd'] : 'não obtido' ) . ( $s['msg'] ? ' — ' . $s['msg'] : '' );
					$linhas[] = 'Resposta bruta: ' . ( '' !== $s['bruto'] ? $s['bruto'] : '(vazia)' );
				}
			}
			$msg = implode( "\n", $linhas );
		} elseif ( 'rodar' === $acao ) {
			$modo = 'aplicar' === $c['modo'] ? 'aplicar' : 'simular';
			self::rodar( $modo );
			$msg = implode( "\n", self::$avisos );
		} elseif ( 'ip' === $acao ) {
			$ips = self::ip_saida();
			update_option( 'mfl_pw_uniplus_api_ip', array( 't' => time(), 'ips' => $ips ), false );
			$msg = ( $ips['v4'] || $ips['v6'] ) ? 'IP de saída verificado.' : 'Não foi possível descobrir o IP de saída.';
		} elseif ( 'limpar' === $acao ) {
			delete_option( self::OPTION_LOG );
			delete_option( self::OPTION_STATE );
			$msg = 'Registro limpo.';
		} else {
			$msg = '';
		}

		set_transient( 'mfl_pw_uniplus_api_msg_' . get_current_user_id(), $msg, 120 );
		wp_safe_redirect( admin_url( 'admin.php?page=mfl-pw-uniplus-api' ) );
		exit;
	}

	private static function botao( $acao, $rotulo, $classe = 'secondary', $confirmar = '' ) {
		?>
		<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" style="display:inline-block;margin:0 8px 8px 0"
			<?php echo $confirmar ? 'onsubmit="return confirm(\'' . esc_js( $confirmar ) . '\')"' : ''; ?>>
			<input type="hidden" name="action" value="mfl_pw_uniplus_api">
			<input type="hidden" name="acao" value="<?php echo esc_attr( $acao ); ?>">
			<?php wp_nonce_field( 'mfl_pw_uniplus_api' ); ?>
			<?php submit_button( $rotulo, $classe, 'submit', false ); ?>
		</form>
		<?php
	}

	public static function admin_page() {
		$c       = self::config();
		$estado  = get_option( self::OPTION_STATE, array() );
		$ipinfo  = get_option( 'mfl_pw_uniplus_api_ip', array() );
		$log     = get_option( self::OPTION_LOG, array() );
		$log     = is_array( $log ) ? array_reverse( $log ) : array();
		$msg_key = 'mfl_pw_uniplus_api_msg_' . get_current_user_id();
		$msg     = get_transient( $msg_key );
		delete_transient( $msg_key );
		$tem_chave = '' !== self::codigo_autorizacao( $c );
		$prox      = wp_next_scheduled( self::CRON_HOOK );
		$modos     = array(
			'off'     => 'Desligado',
			'simular' => 'Simular (só registra o que faria)',
			'aplicar' => 'Aplicar no site',
		);
		?>
		<div class="wrap">
			<h1>Uniplus API: estoque consultado pelo site</h1>
			<p>A cada 15 minutos o site pergunta ao Uniplus o saldo dos produtos que têm SKU (= Código do Uniplus) e liga/atualiza o estoque. Zerou no Uniplus, some do site; voltou, aparece.
				Comece em <strong>Simular</strong>, confira o registro e só então passe para <strong>Aplicar</strong>.</p>

			<?php if ( $msg ) : ?>
				<div class="notice notice-info"><p style="white-space:pre-wrap"><?php echo esc_html( $msg ); ?></p></div>
			<?php endif; ?>

			<h2>1. IP de saída do site</h2>
			<p>A API do Uniplus só aceita chamadas de IP liberado. Este é o IP pelo qual <em>este servidor</em> sai para a internet: é ele que o TI deve liberar.
				Com <strong>Forçar IPv4</strong> ligado (padrão), o site fala com o Uniplus sempre pelo <strong>IPv4</strong> — então é esse o endereço a liberar.</p>
			<?php
			$ips = ! empty( $ipinfo['ips'] ) && is_array( $ipinfo['ips'] ) ? $ipinfo['ips'] : null;
			// Ignora o formato antigo (0.8.0) que não tinha v4/v6.
			if ( $ips && ! isset( $ips['v4'] ) && ! isset( $ips['v6'] ) ) {
				$ips = null;
			}
			if ( $ips ) :
				$v4 = isset( $ips['v4'] ) && is_array( $ips['v4'] ) ? $ips['v4'] : array();
				$v6 = isset( $ips['v6'] ) && is_array( $ips['v6'] ) ? $ips['v6'] : array();
				?>
				<table class="widefat striped" style="max-width:720px">
					<tbody>
						<tr>
							<th style="width:160px">IPv4 <small>(liberar este)</small></th>
							<td><?php echo $v4 ? '<code style="font-size:15px">' . esc_html( implode( '</code>, <code>', $v4 ) ) . '</code>' : '<em>não detectado</em>'; ?></td>
						</tr>
						<tr>
							<th>IPv6</th>
							<td><?php echo $v6 ? '<code>' . esc_html( implode( '</code>, <code>', $v6 ) ) . '</code> <small>(só precisa liberar se desligar o "Forçar IPv4")</small>' : '<em>não detectado</em>'; ?></td>
						</tr>
						<?php if ( ! empty( $ipinfo['ips']['padrao'] ) ) : ?>
							<tr>
								<th>Família padrão</th>
								<td><?php echo 'v6' === ( $ips['padrao_fam'] ?? '' ) ? 'IPv6' : 'IPv4'; ?>
									<small>(a que o servidor usaria sem forçar)</small></td>
							</tr>
						<?php endif; ?>
					</tbody>
				</table>
				<p><small>Verificado em <?php echo esc_html( wp_date( 'd/m/Y H:i', $ipinfo['t'] ) ); ?>.
					<?php if ( self::multiplos_ips( $ips ) ) : ?>
						<strong style="color:#b32d2e">Atenção: há mais de um IP da mesma família — o servidor tem mais de um IP de saída (comum em plano compartilhado). Passe todos ao TI e confirme com a Hostinger se o IP é fixo.</strong>
					<?php elseif ( $v4 ) : ?>
						Confirme com a Hostinger que esse IPv4 é <strong>fixo</strong> (plano compartilhado pode trocar o IP e quebrar a liberação).
					<?php endif; ?></small></p>
			<?php endif; ?>
			<?php self::botao( 'ip', 'Verificar IP de saída' ); ?>

			<h2>2. Acesso à API</h2>
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<input type="hidden" name="action" value="mfl_pw_uniplus_api">
				<input type="hidden" name="acao" value="salvar">
				<?php wp_nonce_field( 'mfl_pw_uniplus_api' ); ?>
				<table class="form-table" role="presentation">
					<tr>
						<th scope="row"><label for="mfl-modo">Modo</label></th>
						<td><select name="modo" id="mfl-modo">
							<?php foreach ( $modos as $k => $rot ) : ?>
								<option value="<?php echo esc_attr( $k ); ?>" <?php selected( $c['modo'], $k ); ?>><?php echo esc_html( $rot ); ?></option>
							<?php endforeach; ?>
						</select></td>
					</tr>
					<tr>
						<th scope="row"><label for="mfl-conta">Conta</label></th>
						<td><input name="conta" id="mfl-conta" class="regular-text" value="<?php echo esc_attr( $c['conta'] ); ?>" placeholder="brinquelandia" autocomplete="off"></td>
					</tr>
					<tr>
						<th scope="row"><label for="mfl-chave">Chave de acesso</label></th>
						<td><input type="password" name="chave" id="mfl-chave" class="regular-text" value="" autocomplete="new-password"
							placeholder="<?php echo '' !== $c['chave'] ? '•••••• (guardada; deixe vazio para manter)' : ''; ?>"></td>
					</tr>
					<tr>
						<th scope="row"><label for="mfl-codigo">Código de autorização</label></th>
						<td><input type="password" name="codigo" id="mfl-codigo" class="regular-text" value="" autocomplete="new-password"
							placeholder="<?php echo '' !== $c['codigo'] ? '•••••• (guardado; deixe vazio para manter)' : ''; ?>">
							<p class="description">Opcional: só se o TI mandar o "Código de autorização" pronto. Se preenchido, vale no lugar de conta + chave.</p>
							<?php if ( $tem_chave ) : ?>
								<label><input type="checkbox" name="apagar_chave" value="1"> Apagar chave e código guardados</label>
							<?php endif; ?></td>
					</tr>
					<tr>
						<th scope="row"><label for="mfl-servidor">Endereço do servidor</label></th>
						<td><input name="servidor" id="mfl-servidor" class="regular-text" value="<?php echo esc_attr( $c['servidor'] ); ?>" placeholder="https://…">
							<p class="description">Deixe vazio para descobrir pela conta (roteador da Intelidata).</p></td>
					</tr>
					<tr>
						<th scope="row"><label for="mfl-filial">Filial</label></th>
						<td><input name="filial" id="mfl-filial" class="small-text" value="<?php echo esc_attr( $c['filial'] ); ?>">
							<p class="description">Código da filial da loja do Leblon. Vazio soma todas as filiais.</p></td>
					</tr>
					<tr>
						<th scope="row"><label for="mfl-lote">Produtos por passada</label></th>
						<td><input type="number" min="1" max="200" name="lote" id="mfl-lote" class="small-text" value="<?php echo (int) $c['lote']; ?>">
							<p class="description">Em rodízio; cada passada também para em <?php echo (int) self::ORCAMENTO_SEG; ?> s.</p></td>
					</tr>
					<tr>
						<th scope="row">Forçar IPv4</th>
						<td><label><input type="checkbox" name="forcar_v4" value="1" <?php checked( ! empty( $c['forcar_v4'] ) ); ?>>
							Falar com o Uniplus sempre pelo IPv4</label>
							<p class="description">Recomendado ligado: garante que o Uniplus veja o IPv4 liberado. Desligue só se o TI liberar o IPv6.</p></td>
					</tr>
					<tr>
						<th scope="row"><label for="mfl-sku">Código para teste</label></th>
						<td><input name="sku_teste" id="mfl-sku" class="small-text" value="<?php echo esc_attr( $c['sku_teste'] ); ?>">
							<p class="description">15685 = BLOCO APARAS.</p></td>
					</tr>
				</table>
				<?php submit_button( 'Salvar' ); ?>
			</form>

			<h2>3. Teste e situação</h2>
			<?php self::botao( 'testar', 'Testar conexão' ); ?>
			<?php self::botao( 'rodar', 'aplicar' === $c['modo'] ? 'Rodar agora (aplicando)' : 'Rodar agora (simulação)', 'aplicar' === $c['modo'] ? 'primary' : 'secondary', 'aplicar' === $c['modo'] ? 'Vai alterar o estoque dos produtos no site. Continuar?' : '' ); ?>

			<p>
				<strong>Chave:</strong> <?php echo $tem_chave ? 'configurada' : 'não configurada'; ?>
				&nbsp;·&nbsp; <strong>Próxima passada automática:</strong>
				<?php echo $prox ? esc_html( wp_date( 'd/m/Y H:i', $prox ) ) : '—'; ?>
				<?php if ( defined( 'DISABLE_WP_CRON' ) && DISABLE_WP_CRON ) : ?>
					<em>(WP-Cron desligado no wp-config: depende do cron do servidor)</em>
				<?php endif; ?>
			</p>
			<?php if ( ! empty( $estado['quando'] ) ) : ?>
				<?php $ct = $estado['cont']; ?>
				<p><strong>Última passada:</strong> <?php echo esc_html( wp_date( 'd/m/Y H:i:s', $estado['quando'] ) ); ?>
					(<?php echo esc_html( $estado['modo'] ); ?>, <?php echo esc_html( $estado['segundos'] ); ?> s) ·
					<?php echo (int) $ct['consultados']; ?> de <?php echo (int) $estado['total']; ?> consultados ·
					<?php echo (int) $ct['achados']; ?> achados · <?php echo (int) $ct['mudancas']; ?> com mudança ·
					<?php echo (int) $ct['sem_codigo']; ?> não achados · <?php echo (int) $ct['erros']; ?> erros</p>
				<?php if ( $estado['abortou'] ) : ?>
					<p style="color:#b32d2e"><strong><?php echo esc_html( $estado['abortou'] ); ?></strong></p>
				<?php endif; ?>
				<?php if ( $estado['amostra'] ) : ?>
					<p><small>Exemplo de resposta: <code><?php echo esc_html( $estado['amostra'] ); ?></code></small></p>
				<?php endif; ?>
			<?php endif; ?>

			<h2>Registro (últimas <?php echo (int) self::MAX_LOG; ?> mudanças e erros)</h2>
			<?php if ( ! $log ) : ?>
				<p><em>Nada registrado ainda. Produtos conferidos sem mudança não entram no registro.</em></p>
			<?php else : ?>
				<table class="widefat striped">
					<thead><tr><th>Quando</th><th>Modo</th><th>SKU</th><th>Produto</th><th>Resultado</th><th>Detalhe</th></tr></thead>
					<tbody>
					<?php foreach ( $log as $row ) : ?>
						<tr>
							<td><?php echo esc_html( wp_date( 'd/m/Y H:i:s', $row['t'] ) ); ?></td>
							<td><?php echo esc_html( $row['modo'] ); ?></td>
							<td><?php echo esc_html( $row['sku'] ); ?></td>
							<td>
								<?php if ( $row['id'] ) : ?>
									<a href="<?php echo esc_url( get_edit_post_link( $row['id'] ) ); ?>"><?php echo esc_html( get_the_title( $row['id'] ) ?: '#' . $row['id'] ); ?></a>
								<?php endif; ?>
							</td>
							<td><?php echo esc_html( $row['acao'] ); ?></td>
							<td><?php echo esc_html( $row['det'] ); ?></td>
						</tr>
					<?php endforeach; ?>
					</tbody>
				</table>
				<p><?php self::botao( 'limpar', 'Limpar registro' ); ?></p>
			<?php endif; ?>
		</div>
		<?php
	}
}
