<?php
// Stubs mínimos de WordPress para exercitar os callbacks reais do snippet.
const MINUTE_IN_SECONDS = 60; const HOUR_IN_SECONDS = 3600; const DAY_IN_SECONDS = 86400;
$T = []; $O = []; $CHAMADAS = []; $FILA = [];
function add_action($h, $f) {} function register_rest_route(...$a) {}
function get_transient($k) { global $T; return $T[$k] ?? false; }
function set_transient($k, $v, $t) { global $T; $T[$k] = $v; }
function get_option($k, $d = false) { global $O; return $O[$k] ?? $d; }
function update_option($k, $v, $a = null) { global $O; $O[$k] = $v; }
function current_time($x) { return '2026-10-20 10:00:00'; }
function sanitize_text_field($s) { return trim((string) $s); }
function sanitize_email($s) { return trim((string) $s); }
function is_wp_error($x) { return false; }
function add_query_arg($q, $u) { return $u . '?' . http_build_query($q); }
function wp_remote_retrieve_body($r) { return $r['body']; }
function wp_remote_retrieve_response_code($r) { return $r['code']; }
function wp_remote_retrieve_header($r, $h) { return $r['headers'][$h] ?? ''; }
function responder($url, $args) { global $CHAMADAS, $FILA; $CHAMADAS[] = [$url, $args]; return array_shift($FILA) ?? ['code'=>200,'body'=>'{}','headers'=>[]]; }
function wp_remote_post($u, $a) { return responder($u, $a); }
function wp_remote_request($u, $a) { return responder($u, $a); }
function wp_remote_get($u, $a) { return responder($u, $a); }
class WP_REST_Response { public $data, $status; function __construct($d, $s = 200) { $this->data = $d; $this->status = $s; } function get_status() { return $this->status; } function get_data() { return $this->data; } }
class WP_REST_Request { private $b; function __construct($b) { $this->b = $b; } function get_json_params() { return json_decode($this->b, true); } function get_body_params() { return []; } function get_body() { return $this->b; } function get_headers() { return []; } function get_param($k) { return null; } }
require $argv[1]; // caminho do PHP de integração

function ok($nome, $cond) { echo ($cond ? 'PASSOU ' : 'FALHOU ') . $nome . "\n"; if (!$cond) $GLOBALS['falhou'] = true; }
$tok = ['code'=>200,'body'=>str_repeat('t', 40),'headers'=>[]];

// payload igual ao que o GHL manda, com Custom Data incompleto (só franquiaId)
$base = ['full_name'=>'Maria Teste','first_name'=>'Maria','phone'=>'+5521999990001','email'=>'m@t.com','contact_id'=>'C1',
         'location'=>['id'=>'E0WCDN9MyksqIgQyNX70'],'calendar'=>['startTime'=>'2026-10-21T15:00:00-03:00','endTime'=>'2026-10-21T15:15:00-03:00'],
         'customData'=>['franquiaId'=>'10']];

// 1. agendamento com Custom Data incompleto + token vencido (401) + lead novo com id só no header Location
$T = []; $O = []; $CHAMADAS = [];
$FILA = [$tok,                                                    // token (cache vazio)
         ['code'=>201,'body'=>'','headers'=>['location'=>'http://spa/api/Lead/777']], // cadastro de emergência
         ['code'=>401,'body'=>'','headers'=>[]],                  // agendar: token vencido
         $tok,                                                    // token novo
         ['code'=>201,'body'=>'{"sessaoAvaliacaoId":1}','headers'=>[]], // agendar de novo: ok
         ['code'=>401,'body'=>'{}','headers'=>[]]];               // escrita no GHL (sem scope)
$r = leads_v1_ghl_agendamento_callback(new WP_REST_Request(json_encode($base)));
ok('agendamento com Custom Data incompleto e token vencido dá 200', $r->get_status() === 200);
ok('lead id lido do header Location (777)', ($r->get_data()['leadId'] ?? null) === 777);
$agendar = array_values(array_filter($CHAMADAS, fn($c) => str_contains($c[0], 'SalvarSessaoAvaliacao')));
$corpo = json_decode($agendar[1][1]['body'], true);
ok('data enviada à Spa no formato Y-m-d H:i:s (15:00)', $corpo['dataHoraInicio'] === '2026-10-21 15:00:00' && $corpo['dataHoraFim'] === '2026-10-21 15:15:00');
ok('franquiaId 10 enviado à Spa', $corpo['franquiaId'] === 10);

// 2. bloqueio de duplicado: marcado pelo webhook (+55...), consultado sem 55
ok('ja-agendou encontra o telefone sem 55', spa_verificar_ja_agendou('21999990001', 10));
$T['spa_ja_agendou_9_5599988887777'] = true; // marcação antiga, gravada com 55
ok('ja-agendou encontra marcação antiga com 55', spa_verificar_ja_agendou('99988887777', 9));

// 3. Spa recusa o horário (400 em texto puro) -> 422 com a mensagem
$T = ['spa_solutions_token' => str_repeat('t', 40), 'spa_lead_5521999990001' => 777]; $O = [];
$FILA = [['code'=>200,'body'=>'{"id":777,"franquiaId":10}','headers'=>[]], // confere o lead do cache na Spa
         ['code'=>400,'body'=>'Horário Indisponível para agendamento!','headers'=>[]]];
$r = leads_v1_ghl_agendamento_callback(new WP_REST_Request(json_encode($base)));
ok('recusa da Spa vira 422 (GHL não fica repetindo)', $r->get_status() === 422);
ok('mensagem da Spa preservada', ($r->get_data()['detalhe']['body'] ?? '') === 'Horário Indisponível para agendamento!');
ok('falha registrada para o /debug', ($O['spa_ultimas_falhas'][0]['rota'] ?? '') === 'ghl-agendamento');

// 4. lead sem franquiaId no Custom Data: unidade descoberta pelo Location ID
$T = ['spa_solutions_token' => str_repeat('t', 40)]; $O = []; $CHAMADAS = [];
$lead = $base; $lead['customData'] = [];
$FILA = [['code'=>201,'body'=>'{"id":888}','headers'=>[]], ['code'=>401,'body'=>'{}','headers'=>[]]];
$r = leads_v1_ghl_lead_callback(new WP_REST_Request(json_encode($lead)));
ok('lead sem Custom Data nenhum dá 200', $r->get_status() === 200);
ok('unidade 10 descoberta pelo Location ID', ($r->get_data()['franquiaId'] ?? null) === 10);
$cad = json_decode($CHAMADAS[0][1]['body'], true);
ok('nome e telefone vieram dos dados padrão do GHL', $cad['Nome'] === 'Maria Teste' && $cad['Telefone'] === '+5521999990001');

// 5. unidade desconhecida não vai mais como FranquiaId 0
$T = []; $O = []; $CHAMADAS = []; $FILA = [];
$x = $base; $x['customData'] = ['franquiaId' => '99']; $x['location'] = ['id' => 'OUTRA'];
$r = leads_v1_ghl_lead_callback(new WP_REST_Request(json_encode($x)));
ok('unidade desconhecida é recusada sem chamar a Spa', $r->get_status() === 400 && count($CHAMADAS) === 0);

// 6. Custom Data completo (como está na Imperatriz) continua igual
$T = ['spa_solutions_token' => str_repeat('t', 40), 'spa_lead_5599988887777' => 555]; $O = []; $CHAMADAS = [];
$imp = ['customData'=>['nome'=>'Ana','telefone'=>'+5599988887777','franquiaId'=>'9','datahorainicio'=>'2026-10-22 08:30:00']];
$FILA = [['code'=>200,'body'=>'{"id":555,"franquiaId":9}','headers'=>[]], ['code'=>201,'body'=>'{}','headers'=>[]]];
$r = leads_v1_ghl_agendamento_callback(new WP_REST_Request(json_encode($imp)));
$corpo = json_decode($CHAMADAS[1][1]['body'], true);
ok('Imperatriz (Custom Data completo) segue funcionando', $r->get_status() === 200 && $corpo['franquiaId'] === 9 && $corpo['dataHoraInicio'] === '2026-10-22 08:30:00' && $corpo['dataHoraFim'] === '2026-10-22 08:45:00');

// 7. v6: telefone já era lead em OUTRA unidade -> cria lead novo na Pátio (antes só atualizava o antigo)
$T = ['spa_solutions_token' => str_repeat('t', 40), 'spa_lead_5521999990001' => 300]; $O = []; $CHAMADAS = [];
$lead = $base;
$FILA = [['code'=>200,'body'=>'{"id":300,"franquiaId":9}','headers'=>[]], // lead 300 é da Imperatriz
         ['code'=>201,'body'=>'{"id":901}','headers'=>[]],               // cadastro novo na Pátio
         ['code'=>200,'body'=>'{}','headers'=>[]]];                      // escrita no GHL
$r = leads_v1_ghl_lead_callback(new WP_REST_Request(json_encode($lead)));
ok('lead de outra unidade: cria novo (901) com POST', $r->get_status() === 200 && ($r->get_data()['leadId'] ?? null) === 901 && str_ends_with($CHAMADAS[1][0], '/api/Lead') && ($CHAMADAS[1][1]['method'] ?? 'POST') === 'POST');
ok('cache novo gravado por unidade (telefone sem 55)', ($T['spa_lead_10_21999990001'] ?? null) === 901 && ($T['spa_lead_ct_10_C1'] ?? null) === 901);
ok('envio registrado no /debug com a ação', str_starts_with($O['spa_ultimos_envios'][0]['acao'] ?? '', 'criado (lead antigo 300'));

// 8. v6: lead do cache foi apagado na Spa (404) -> cria novo
$T = ['spa_solutions_token' => str_repeat('t', 40), 'spa_lead_10_5521999990001' => 400]; $O = []; $CHAMADAS = [];
$FILA = [['code'=>404,'body'=>'','headers'=>[]], ['code'=>201,'body'=>'{"id":902}','headers'=>[]], ['code'=>200,'body'=>'{}','headers'=>[]]];
$r = leads_v1_ghl_lead_callback(new WP_REST_Request(json_encode($lead)));
ok('lead apagado na Spa: cria novo (902)', ($r->get_data()['leadId'] ?? null) === 902);

// 9. v6: lead existe na mesma unidade -> atualiza sem voltar o status pra Novo
$T = ['spa_solutions_token' => str_repeat('t', 40), 'spa_lead_10_5521999990001' => 500]; $O = []; $CHAMADAS = [];
$FILA = [['code'=>200,'body'=>'{"id":500,"franquiaId":10}','headers'=>[]], ['code'=>200,'body'=>'','headers'=>[]], ['code'=>200,'body'=>'{}','headers'=>[]]];
$r = leads_v1_ghl_lead_callback(new WP_REST_Request(json_encode($lead)));
$put = json_decode($CHAMADAS[1][1]['body'], true);
ok('mesma unidade: atualiza o 500 com PUT', ($r->get_data()['leadId'] ?? null) === 500 && ($CHAMADAS[1][1]['method'] ?? '') === 'PUT');
ok('atualização não manda Status (não desfaz Agendado)', !isset($put['Status']));

// 10. v6: Spa fora do ar na conferência (500) -> mantém o comportamento antigo (atualiza)
$T = ['spa_solutions_token' => str_repeat('t', 40), 'spa_lead_10_5521999990001' => 500]; $O = []; $CHAMADAS = [];
$FILA = [['code'=>500,'body'=>'','headers'=>[]], ['code'=>200,'body'=>'','headers'=>[]], ['code'=>200,'body'=>'{}','headers'=>[]]];
$r = leads_v1_ghl_lead_callback(new WP_REST_Request(json_encode($lead)));
ok('Spa sem resposta na conferência: segue atualizando o 500', ($r->get_data()['leadId'] ?? null) === 500);

// 11. v6: agendamento com lead do cache de outra unidade -> cadastra na Pátio antes de agendar
$T = ['spa_solutions_token' => str_repeat('t', 40), 'spa_lead_5521999990001' => 300]; $O = []; $CHAMADAS = [];
$FILA = [['code'=>200,'body'=>'{"id":300,"franquiaId":9}','headers'=>[]], ['code'=>201,'body'=>'{"id":903}','headers'=>[]],
         ['code'=>201,'body'=>'{}','headers'=>[]], ['code'=>200,'body'=>'{}','headers'=>[]]];
$r = leads_v1_ghl_agendamento_callback(new WP_REST_Request(json_encode($base)));
$ag = json_decode($CHAMADAS[2][1]['body'], true);
ok('agendamento usa o lead novo da Pátio (903)', $r->get_status() === 200 && $ag['leadId'] === 903 && $ag['franquiaId'] === 10);

// 12. v6.1: GHL mandando a data em português (causa das falhas de 06 a 11/11/2026)
ok('data em português vira Y-m-d H:i:s', spa_normalizar_data_hora('quarta-feira, 11 de novembro de 2026 às 09:15') === '2026-11-11 09:15:00');
ok('março com cedilha', spa_normalizar_data_hora('sexta-feira, 6 de março de 2026 às 18:45') === '2026-03-06 18:45:00');
ok('português com AM/PM', spa_normalizar_data_hora('terça-feira, 10 de novembro de 2026 às 1:30 PM') === '2026-11-10 13:30:00');
ok('ISO continua igual', spa_normalizar_data_hora('2026-10-21T15:00:00-03:00') === '2026-10-21 15:00:00');
$T = ['spa_solutions_token' => str_repeat('t', 40), 'spa_lead_10_5521999990001' => 500]; $O = []; $CHAMADAS = [];
$pt = ['customData'=>['franquiaId'=>'10','nome'=>'Maria','telefone'=>'+5521999990001',
       'dataHoraInicio'=>'quarta-feira, 11 de novembro de 2026 às 09:15','dataHoraFim'=>'quarta-feira, 11 de novembro de 2026 às 09:30']];
$FILA = [['code'=>200,'body'=>'{"id":500,"franquiaId":10}','headers'=>[]], ['code'=>201,'body'=>'{}','headers'=>[]], ['code'=>200,'body'=>'{}','headers'=>[]]];
$r = leads_v1_ghl_agendamento_callback(new WP_REST_Request(json_encode($pt)));
$ag = json_decode($CHAMADAS[1][1]['body'], true);
ok('agendamento com data em português chega certo na Spa', $r->get_status() === 200 && $ag['dataHoraInicio'] === '2026-11-11 09:15:00' && $ag['dataHoraFim'] === '2026-11-11 09:30:00');

// 13. v6.2: tag "lead novo"
$tagDel = fn() => array_values(array_filter($GLOBALS['CHAMADAS'], fn($c) => str_ends_with($c[0], '/tags') && ($c[1]['method'] ?? '') === 'DELETE'));
// a) já era lead conhecido nessa unidade -> tira a tag
$T = ['spa_solutions_token' => str_repeat('t', 40), 'spa_lead_10_5521999990001' => 500]; $O = []; $CHAMADAS = [];
$FILA = [['code'=>200,'body'=>'{"id":500,"franquiaId":10}','headers'=>[]], ['code'=>200,'body'=>'','headers'=>[]], ['code'=>200,'body'=>'{}','headers'=>[]]];
leads_v1_ghl_lead_callback(new WP_REST_Request(json_encode($lead)));
$d = $tagDel();
ok('já existia como lead: remove a tag "lead novo" do contato C1', count($d) === 1 && str_contains($d[0][0], '/contacts/C1/tags') && json_decode($d[0][1]['body'], true)['tags'] === ['lead novo']);
ok('envio registra ja_existia e tag removida', ($O['spa_ultimos_envios'][0]['ja_existia'] ?? null) === true && str_starts_with($O['spa_ultimos_envios'][0]['tag_lead_novo'] ?? '', 'removida'));
// b) lead novo, telefone já é cliente na Spa -> tira a tag
$T = ['spa_solutions_token' => str_repeat('t', 40)]; $O = []; $CHAMADAS = [];
$FILA = [['code'=>201,'body'=>'{"id":950}','headers'=>[]], ['code'=>200,'body'=>'{"id":950,"telefoneJaEhCliente":true}','headers'=>[]], ['code'=>200,'body'=>'{}','headers'=>[]], ['code'=>200,'body'=>'{}','headers'=>[]]];
leads_v1_ghl_lead_callback(new WP_REST_Request(json_encode($lead)));
ok('telefone já é cliente: remove a tag', count($tagDel()) === 1);
// c) lead novo de verdade -> mantém a tag
$T = ['spa_solutions_token' => str_repeat('t', 40)]; $O = []; $CHAMADAS = [];
$FILA = [['code'=>201,'body'=>'{"id":951}','headers'=>[]], ['code'=>200,'body'=>'{"id":951,"telefoneJaEhCliente":false}','headers'=>[]], ['code'=>200,'body'=>'{}','headers'=>[]]];
leads_v1_ghl_lead_callback(new WP_REST_Request(json_encode($lead)));
ok('lead novo de verdade: mantém a tag', count($tagDel()) === 0 && ($O['spa_ultimos_envios'][0]['tag_lead_novo'] ?? '') === 'mantida');

// 14. v6.3: tag da área do formulário
$tagAdd = fn() => array_values(array_filter($GLOBALS['CHAMADAS'], fn($c) => str_ends_with($c[0], '/tags') && ($c[1]['method'] ?? 'POST') === 'POST' && !isset($c[1]['method'])));
// a) área no corpo do webhook (campo do formulário)
$T = ['spa_solutions_token' => str_repeat('t', 40)]; $O = []; $CHAMADAS = [];
$x = $lead; $x['Selecione seu procedimento'] = 'Buço';
$FILA = [['code'=>201,'body'=>'{"id":960}','headers'=>[]]];
leads_v1_ghl_lead_callback(new WP_REST_Request(json_encode($x)));
$a = $tagAdd();
ok('área no webhook: tag "buço" no contato', count($a) === 1 && json_decode($a[0][1]['body'], true)['tags'] === ['buço'] && str_contains($a[0][0], '/contacts/C1/tags'));
// b) área só no contato do GHL (campo personalizado)
$T = ['spa_solutions_token' => str_repeat('t', 40)]; $O = []; $CHAMADAS = [];
$FILA = [['code'=>201,'body'=>'{"id":961}','headers'=>[]], ['code'=>200,'body'=>'{"id":961}','headers'=>[]],
         ['code'=>200,'body'=>'{"contact":{"customFields":[{"id":"6g2o3T7C5P9nmSPkcFoK","value":"Axila"}]}}','headers'=>[]]];
leads_v1_ghl_lead_callback(new WP_REST_Request(json_encode($lead)));
$a = $tagAdd();
ok('área lida do contato: tag "axila"', count($a) === 1 && json_decode($a[0][1]['body'], true)['tags'] === ['axila']);
ok('tag da área registrada no /debug', str_starts_with($O['spa_ultimos_envios'][0]['tag_area'] ?? '', 'axila'));
// c) sem área: nenhuma tag
$T = ['spa_solutions_token' => str_repeat('t', 40)]; $O = []; $CHAMADAS = [];
$FILA = [['code'=>201,'body'=>'{"id":962}','headers'=>[]], ['code'=>200,'body'=>'{"id":962}','headers'=>[]], ['code'=>200,'body'=>'{"contact":{"customFields":[]}}','headers'=>[]]];
leads_v1_ghl_lead_callback(new WP_REST_Request(json_encode($lead)));
ok('sem área escolhida: não coloca tag', count($tagAdd()) === 0 && ($O['spa_ultimos_envios'][0]['tag_area'] ?? '') === 'sem área');

// 15. v6.4: formulário com "+5521..." e agendamento com "21..." (caso Pátio, dez/2026) -> mesmo lead
$T = ['spa_solutions_token' => str_repeat('t', 40)]; $O = []; $CHAMADAS = [];
$FILA = [['code'=>201,'body'=>'{"id":18220}','headers'=>[]], ['code'=>200,'body'=>'{"id":18220,"franquiaId":10}','headers'=>[]], ['code'=>200,'body'=>'{"contact":{"customFields":[]}}','headers'=>[]]];
leads_v1_ghl_lead_callback(new WP_REST_Request(json_encode($lead))); // telefone +5521999990001, contato C1
$ag = ['contact_id'=>'C1','location'=>['id'=>'E0WCDN9MyksqIgQyNX70'],
       'customData'=>['franquiaId'=>'10','nome'=>'Maria','telefone'=>'(21) 99999-0001','dataHoraInicio'=>'2026-12-11T11:00:00-03:00']];
$CHAMADAS = [];
$FILA = [['code'=>200,'body'=>'{"id":18220,"franquiaId":10}','headers'=>[]], ['code'=>201,'body'=>'{}','headers'=>[]], ['code'=>200,'body'=>'{}','headers'=>[]]];
$r = leads_v1_ghl_agendamento_callback(new WP_REST_Request(json_encode($ag)));
$cad = array_filter($CHAMADAS, fn($c) => str_ends_with($c[0], '/api/Lead') && !isset($c[1]['method']));
ok('agendamento usa o lead do formulário (18220), sem cadastrar outro', $r->get_status() === 200 && ($r->get_data()['leadId'] ?? null) === 18220 && count($cad) === 0);
// mesmo contato, telefone diferente: acha pelo contact_id
$ag2 = $ag; $ag2['customData']['telefone'] = '+55 21 98888-7777';
$CHAMADAS = []; $FILA = [['code'=>200,'body'=>'{"id":18220,"franquiaId":10}','headers'=>[]], ['code'=>201,'body'=>'{}','headers'=>[]], ['code'=>200,'body'=>'{}','headers'=>[]]];
$r = leads_v1_ghl_agendamento_callback(new WP_REST_Request(json_encode($ag2)));
ok('mesmo contato do GHL com outro telefone: acha pelo contato', ($r->get_data()['leadId'] ?? null) === 18220);

exit(empty($falhou) ? 0 : 1);
