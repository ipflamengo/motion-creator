/* =====================================================================
   MOTION KIT — módulo para o Holyrics (2.24+; feito para a 2.30)

   Mostra, no painel de módulos (abaixo da barra de favoritos), os botões
   do controle central do Motion Kit:
     - um botão por item pronto (clique: escolhe Projeção / Live / Ambos)
     - Tirar / Próxima / Pausar de cada canal, acesos quando há motion no ar
   e tira o motion da projeção quando o Holyrics exibe uma música, texto,
   versículo ou aviso (opcional, nas configurações do módulo).

   Instalação: docs/integracao-obs-holyrics.md (seção "Módulo do Holyrics").
   O servidor do Motion Kit (iniciar-servidor.bat) precisa estar aberto.
   ===================================================================== */

var MK = { estado: null, assinatura: '', erro: '' };

function info() {
  return {
    id: 'motion_kit',
    name: 'Motion Kit',
    description: '<b>Motion Kit</b>: dispara os motions (contagens, avisos, terço inferior) na projeção e na live, ' +
      'pelo controle central do Motion Kit. Precisa do servidor do Motion Kit aberto (iniciar-servidor.bat).',
    allowed_requests: [
      'http://localhost:8080',
      'http://127.0.0.1:8080'
    ],
    min_version: '2.24.0'
  };
}

function settings(moduleInfo) {
  var arr = [];
  arr.push({
    id: 'servidor',
    name: 'Endereço do servidor do Motion Kit',
    type: 'string',
    default_value: 'http://localhost:8080'
  });
  arr.push({
    id: 'tirar_ao_exibir',
    name: 'Tirar o motion da projeção quando o Holyrics exibir música, texto, versículo ou aviso',
    type: 'boolean',
    default_value: true
  });
  arr.push({
    id: 'mostrar_live',
    name: 'Mostrar os botões da live',
    type: 'boolean',
    default_value: true
  });
  return arr;
}

/* ------------------------------------------------------------------
   comunicação com o servidor (http://localhost:8080/api/...)
   ------------------------------------------------------------------ */
function mkBase(module) {
  var b = (module && module.settings && module.settings.servidor) || 'http://localhost:8080';
  return String(b).replace(/\/+$/, '');
}
function mkJson(r) {
  if (r === null || r === undefined) return null;
  if (typeof r === 'object') return r;
  try { return JSON.parse(String(r)); } catch (e) { return null; }
}
function mkGet(module, caminho) {
  var r = h.apiRequest(mkBase(module) + caminho, { type: 'GET', timeout: 2000 });
  return mkJson(r);
}
function mkPost(module, caminho, obj) {
  var r = h.apiRequest(mkBase(module) + caminho, {
    type: 'POST',
    headers: { 'Content-Type': 'application/json' },
    data: JSON.stringify(obj),
    timeout: 4000
  });
  var j = mkJson(r);
  if (!j) { h.notificationError('Motion Kit: o servidor não respondeu. Ele está aberto?', 5); return null; }
  if (j.erro) { h.notificationError('Motion Kit: ' + j.erro, 5); return null; }
  MK.estado = j;
  return j;
}
function mkComando(module, canal, acao, extra) {
  var c = { canal: canal, acao: acao };
  for (var k in (extra || {})) c[k] = extra[k];
  var j = mkPost(module, '/api/comando', c);
  if (module.repaintPanel) module.repaintPanel();
  return j;
}
function mkCanal(id) { return MK.estado && MK.estado.canais ? MK.estado.canais[id] : null; }

/* atualiza o estado a cada segundo; se a lista de itens mudar, remonta os botões */
function mkAtualiza(module) {
  var j = mkGet(module, '/api/estado');
  if (!j) { MK.erro = 'sem servidor'; MK.estado = null; }
  else { MK.erro = ''; MK.estado = j; }
  var ass = j ? (j.itens || []).map(function (i) { return i.id + ':' + i.nome; }).join('|') : 'x';
  if (ass !== MK.assinatura) { MK.assinatura = ass; if (module.updatePanel) module.updatePanel(); }
  else if (module.repaintPanel) module.repaintPanel();
}

function startup(module) {
  module.log('Motion Kit: iniciando, servidor {}', [mkBase(module)]);
  try { mkAtualiza(module); } catch (e) { module.log('Motion Kit: {}', [String(e)]); }
}

function loops(module) {
  return [{
    name: 'motion_kit_estado',
    delay: 1000,
    action: function (evt) { mkAtualiza(module); }
  }];
}

/* ------------------------------------------------------------------
   botões
   ------------------------------------------------------------------ */
function mkStatusItem(it) {
  var no = [];
  ['projecao', 'live'].forEach(function (c) {
    var k = mkCanal(c);
    if (k && k.atual && k.atual.item === it.id) no.push(k.nome);
  });
  if (!no.length) return { hint: it.telaNome || it.tela || '' };
  return { active: true, iconColor: '#e5534b', hint: 'No ar: ' + no.join(' + ') };
}
function mkStatusCanal(id, precisa) {
  var k = mkCanal(id);
  if (!MK.estado) return { iconColor: 'gray', hint: 'Servidor do Motion Kit fechado' };
  if (!k || !k.atual) return { iconColor: 'gray', hint: 'Nada no ar' };
  if (precisa && !(k.motion ? k.motion[precisa] : true)) return { iconColor: 'gray', hint: 'Este motion não tem essa ação' };
  return { active: true, hint: 'No ar: ' + k.atual.nome };
}

function actions(module) {
  var arr = [];
  var live = !module.settings || module.settings.mostrar_live !== false;
  var itens = (MK.estado && MK.estado.itens) || [];

  if (!MK.estado) {
    arr.push({
      id: 'mk_sem_servidor',
      name: 'Motion Kit: servidor fechado',
      icon: 'sync_problem',
      action: function (evt) { mkAtualiza(module); },
      status: function (evt) { return { iconColor: 'orange', hint: 'Abra o iniciar-servidor.bat (' + mkBase(module) + ')' }; }
    });
    return arr;
  }

  itens.forEach(function (it) {
    var sub = [{
      id: 'mk_p_' + it.id, name: 'Projeção', icon: 'tv',
      action: function (evt) { mkComando(module, 'projecao', 'exibir', { item: it.id }); }
    }];
    if (live) {
      sub.push({ id: 'mk_l_' + it.id, name: 'Live', icon: 'live_tv', action: function (evt) { mkComando(module, 'live', 'exibir', { item: it.id }); } });
      sub.push({ id: 'mk_a_' + it.id, name: 'Projeção + Live', icon: 'cast', action: function (evt) { mkComando(module, 'ambos', 'exibir', { item: it.id }); } });
    }
    arr.push({
      id: 'mk_item_' + it.id,
      name: it.nome,
      icon: it.sobreposicao ? 'subtitles' : 'play_arrow',
      action: sub,
      status: function (evt) { return mkStatusItem(it); }
    });
  });

  var canais = live ? [['projecao', 'Projeção'], ['live', 'Live']] : [['projecao', 'Projeção']];
  canais.forEach(function (c) {
    var id = c[0], nome = c[1];
    arr.push({
      id: 'mk_tirar_' + id, name: 'Tirar · ' + nome, icon: 'stop',
      action: function (evt) { mkComando(module, id, 'tirar'); },
      status: function (evt) { return mkStatusCanal(id); }
    });
    arr.push({
      id: 'mk_prox_' + id, name: 'Próxima · ' + nome, icon: 'skip_next',
      action: function (evt) { mkComando(module, id, 'proxima'); },
      status: function (evt) { return mkStatusCanal(id, 'proxima'); }
    });
    arr.push({
      id: 'mk_pausa_' + id, name: 'Pausar/Continuar · ' + nome, icon: 'pause',
      action: function (evt) {
        var k = mkCanal(id);
        mkComando(module, id, k && k.motion && k.motion.pausado ? 'continuar' : 'pausar');
      },
      status: function (evt) {
        var k = mkCanal(id), s = mkStatusCanal(id, 'pausa');
        if (k && k.motion && k.motion.pausado) { s.icon = 'play_arrow'; s.iconColor = '#f0b35a'; s.hint = 'Pausado: clique para continuar'; }
        return s;
      }
    });
  });
  return arr;
}

/* ------------------------------------------------------------------
   o Holyrics exibiu algo: o motion sai da projeção (se configurado)
   ------------------------------------------------------------------ */
function mkTiraProjecao(module, o) {
  if (module.settings && module.settings.tirar_ao_exibir === false) return;
  var k = mkCanal('projecao');
  if (k && k.atual) mkComando(module, 'projecao', 'tirar');
}
function triggers(module) {
  var arr = [];
  ['any_song', 'any_text', 'any_verse', 'any_announcement'].forEach(function (tipo) {
    arr.push({
      when: 'displaying',
      item: tipo,
      action: function (obj) { mkTiraProjecao(module, obj); }
    });
  });
  return arr;
}
