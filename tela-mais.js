// "Mais": atalhos para módulos, preferências, lembretes, privacidade, backup e cópias automáticas.
import { $, esc, ic, today, LEMB, TIPO, TEMAS, plural, diasSemBackup, emailValido } from './app-util.js';
import { app, salvar, VERSAO_APP, listarCopias, lerCopia, substituirDados, migrar, novo, idbDisponivel, marcarDesfazer } from './app-dados.js';
import { aberta } from './app-regras.js';
import { acoes, forms, telas, aoMudar, abrirFolha, fecharFolha, cabecalho, aviso, cabecalhoTela } from './app-ui.js';
import { permissaoAtual, pedirPermissao, avisar } from './app-notif.js';
import { conteudoBackup, ehEnvelope, abrirBackupCifrado, estadoSync, syncAtiva, temSenha, ativarSync, desativarSync, sincronizar, transporteNativoDisponivel } from './app-sync.js';
import { webConectado, temPin, definirPin } from './app-web.js';
import { resumoFechado, textoExpediente } from './tela-fechado.js';
import { resumoGoogle } from './tela-google.js';

export const instalacao = { evento: null };

function render() {
  const db = app.db, perm = permissaoAtual(), nat = !!app.nativo;
  const pTxt = { granted: 'Ativadas', denied: nat ? 'Desativadas nos ajustes do celular' : 'Bloqueadas no navegador', default: 'Desativadas', indisponivel: 'Não suportadas aqui' }[perm] || perm;
  const ativos = db.pacientes.filter(p => p.ativo !== false).length;
  return `${cabecalhoTela('Organização e ajustes', 'Mais')}
  <div class="sec">
   <button class="item" data-act="tab" data-tab="servicos">${ic('layers')}<div class="grow"><div class="t">Serviços</div><div class="meta">${plural(db.servicos.filter(s => !s.arquivado).length, 'frente de atuação', 'frentes de atuação')}</div></div>${ic('r')}</button>
   <button class="item" data-act="tab" data-tab="pacientes">${ic('users')}<div class="grow"><div class="t">Pacientes</div><div class="meta">${plural(ativos, 'ativo')}</div></div>${ic('r')}</button>
  </div>
  <p class="note">Projetos, Anotações e Relatórios chegam na próxima atualização.</p>

  <h2>Minha conta</h2><div class="sec"><button class="item" data-act="conta">${ic('user')}<div class="grow"><div class="t">${db.nome ? esc(db.nome) : 'Seu nome'}</div><div class="meta">${db.cfg.backup.email ? esc(db.cfg.backup.email) : 'Cadastre seu e-mail para receber os backups'}</div></div>${ic('r')}</button></div>

  <h2>Aparência</h2><div class="temas">${Object.entries(TEMAS).map(([k, t]) => `<button class="tema ${(db.cfg.tema || 'classico') === k ? 'on' : ''}" data-act="tema" data-tema="${k}"><span class="amostra">${t.cores.map(c => `<i style="background:${c}"></i>`).join('')}</span>${t.nome}</button>`).join('')}</div>
  <p class="note">O modo claro ou escuro segue o do celular. Cada tema tem as duas versões.</p>

  <h2>Lembretes</h2><div class="sec">
   <div class="item"><div class="grow"><div class="t">Notificações</div><div class="meta">${pTxt}</div></div>${perm === 'default' || (nat && perm === 'denied') ? `<button class="chip on" data-act="permissao">${perm === 'denied' ? 'Abrir ajustes' : 'Ativar'}</button>` : ''}</div>
   ${nat ? `<div class="item"><div class="grow"><div class="t">Som forte</div><div class="meta">Usa o toque de alarme do celular, mais alto e mais longo que o de notificação</div></div><label class="tog"><input type="checkbox" data-cfg="somForte" ${db.cfg.somForte !== false ? 'checked' : ''}><span></span></label></div>
   <button class="item" data-act="ajustesSom">${ic('gear')}<div class="grow"><div class="t">Escolher o som</div><div class="meta">Abre os ajustes do Android para este alerta (toque, vibração, tela bloqueada)</div></div>${ic('ext')}</button>
   ${bateriaItem()}` : ''}
   <button class="item" data-act="testeAlerta">${ic('bell')}<div class="grow"><div class="t">Testar alerta agora</div></div></button>
   ${nat ? `<button class="item" data-act="testeFechado">${ic('clock')}<div class="grow"><div class="t">Testar com o app fechado</div><div class="meta">O alerta toca em 1 minuto; feche o app e bloqueie a tela</div></div></button>` : ''}
   <button class="item" data-act="cfgAtraso">${ic('alert')}<div class="grow"><div class="t">Tarefas atrasadas</div><div class="meta">${textoAtraso(db.cfg.atraso)}</div></div>${ic('r')}</button>
   <button class="item" data-act="lembretesPadrao">${ic('clock')}<div class="grow"><div class="t">Lembrete padrão</div><div class="meta">${Object.entries(TIPO).map(([k, v]) => v + ': ' + LEMB[String(db.cfg.lembretePadrao[k])].toLowerCase()).join(' · ')} · Tarefa: ${LEMB[String(db.cfg.lembretePadrao.tarefa)].toLowerCase()}</div></div>${ic('r')}</button>
  </div>
  <p class="note">${nat ? 'Os alertas chegam mesmo com o app fechado e o celular bloqueado. O volume segue o <b>volume de notificações</b> do celular, e o modo <b>Não perturbe</b> silencia os alertas. Use <b>Testar com o app fechado</b> para conferir.' : 'Os alertas tocam quando o app está aberto ou foi usado há pouco. Para alarme garantido com o celular bloqueado, use o APK ou o botão <b>Google Agenda</b> no compromisso.'}</p>

  <h2>Agenda</h2><div class="sec">${resumoGoogle() ? `<button class="item" data-act="google">${ic('cal')}<div class="grow"><div class="t">Google Agenda</div><div class="meta">${resumoGoogle()}</div></div>${ic('r')}</button>` : ''}<button class="item" data-act="fechadoLista">${ic('lock')}<div class="grow"><div class="t">Agenda fechada</div><div class="meta">${(n => n ? n + (n > 1 ? ' períodos fechados' : ' período fechado') + ' daqui para a frente' : 'Férias, folgas, capacitações e reuniões')(resumoFechado().vindo)}</div></div>${ic('r')}</button><button class="item" data-act="expediente">${ic('clock')}<div class="grow"><div class="t">Horário de atendimento</div><div class="meta">${textoExpediente()}</div></div>${ic('r')}</button><div class="item"><div class="grow"><div class="t">Oferecer envio do resumo ao salvar</div><div class="meta">Ao criar compromisso, atividade ou tarefa, pergunta se quer mandar por WhatsApp ou SMS</div></div><label class="tog"><input type="checkbox" data-cfg="ofertarEnvio" ${db.cfg.ofertarEnvio !== false ? 'checked' : ''}><span></span></label></div><button class="item" data-act="cfgObrig">${ic('check')}<div class="grow"><div class="t">Campos obrigatórios</div><div class="meta">${textoObrig(db.cfg.obrig)}</div></div>${ic('r')}</button><div class="item"><div class="grow"><div class="t">Semana começa no domingo</div><div class="meta">Como no Google Agenda. Desligado, começa na segunda</div></div><label class="tog"><input type="checkbox" data-cfg="semanaDomingo" ${db.cfg.semanaDomingo !== false ? 'checked' : ''}><span></span></label></div><div class="item"><div class="grow"><div class="t">Mostrar feriados nacionais</div><div class="meta">Feriados e pontos facultativos nacionais na agenda e na tela inicial</div></div><label class="tog"><input type="checkbox" data-cfg="feriados" ${db.cfg.feriados !== false ? 'checked' : ''}><span></span></label></div></div>
  <p class="note">Feriados estaduais e municipais não entram; se precisar, crie um compromisso.</p>

  ${app.web ? `<h2>Este computador</h2><div class="sec">
   <button class="item" data-act="webPin">${ic('alert')}<div class="grow"><div class="t">Bloqueio com PIN</div><div class="meta">${temPin() ? 'Ligado · tranca após 5 min sem uso' : 'Desligado · recomendado em computador compartilhado'}</div></div>${ic('r')}</button>
   <button class="item" data-act="webSair">${ic('x')}<div class="grow"><div class="t">Sair deste computador</div><div class="meta">Apaga a agenda deste navegador (no celular e no Drive tudo continua)</div></div></button></div>` : ''}
  <h2>Privacidade</h2><div class="sec"><div class="item"><div class="grow"><div class="t">Modo discreto</div><div class="meta">Mostra só as iniciais dos pacientes na tela</div></div><label class="tog"><input type="checkbox" data-cfg="discreto" ${db.cfg.discreto ? 'checked' : ''}><span></span></label></div></div>
  <p class="note">Seus dados ficam neste aparelho. Só vão para a internet os backups que você enviar ao seu e-mail ou ao seu Google Drive e, se ligada, a sincronização entre aparelhos (sempre criptografada com a sua senha). Cada pessoa que instala o app tem a própria agenda. Nas notificações, pacientes aparecem sempre por iniciais.</p>

  <h2>Backup e segurança</h2><div class="sec">
   <button class="item" data-act="enviarBackup">${ic('send')}<div class="grow"><div class="t">Enviar backup por e-mail</div><div class="meta">${textoBackup(db.cfg)}</div></div></button>
   ${itemSync()}
   ${nat ? itemDrive(db.cfg.backup) : ''}
   ${nat ? itemAuto(db.cfg.backup) : ''}
   <button class="item" data-act="exportar">${ic('save')}<div class="grow"><div class="t">Salvar backup no aparelho</div><div class="meta">Gera um arquivo com todos os dados</div></div></button>
   <button class="item" data-act="importar">${ic('rep')}<div class="grow"><div class="t">Restaurar de arquivo</div><div class="meta">Uma cópia do estado atual é guardada antes</div></div></button>
   <button class="item" data-act="copias">${ic('hist')}<div class="grow"><div class="t">Cópias automáticas</div><div class="meta">Uma por dia, das últimas 7 aberturas</div></div>${ic('r')}</button>
  </div>
  <p class="note">${db.cfg.backup.lembrete ? 'O app lembra você de enviar o backup uma vez por semana. ' : ''}Para restaurar num celular novo, baixe o anexo do e-mail e use <b>Restaurar de arquivo</b>. Se o app for desinstalado${nat ? '' : ' ou os dados do navegador forem apagados'}, as cópias automáticas também se perdem.</p>
  ${!idbDisponivel() ? '<div class="banner">' + ic('alert') + '<span>O armazenamento principal não está disponível neste navegador; usando o modo de reserva. Faça backups com frequência.</span></div>' : ''}
  ${instalacao.evento ? `<div class="btns"><button class="btn pri" data-act="instalar">Instalar app neste aparelho</button></div>` : ''}
  <div class="btns"><button class="btn dan" data-act="zerar">Apagar todos os dados</button></div>
  <p class="note centro">EasyDay · versão ${VERSAO_APP}${nat ? ' (Android)' : ''}</p>`;
}
telas.mais = { render, fab: null };

acoes.tema = el => { app.db.cfg.tema = el.dataset.tema; salvar(); app.render(); };
acoes.permissao = () => pedirPermissao(false);
const forteAtivo = () => app.db.cfg.somForte !== false;
acoes.testeAlerta = () => {
  pedirPermissao(true);
  if (app.nativo && typeof app.nativo.testar === 'function') { try { app.nativo.testar(0, forteAtivo()); } catch (e) { /* ignora */ } avisar('Teste de alerta', 'Assim chegam os lembretes da sua agenda', 'teste-app'); return; }
  setTimeout(() => avisar('Teste de alerta', 'Assim chegam os lembretes da sua agenda', 'teste'), 400);
};
acoes.testeFechado = () => {
  if (!app.nativo || typeof app.nativo.testar !== 'function') return aviso('Atualize o APK para usar este teste');
  pedirPermissao(true);
  try { app.nativo.testar(60, forteAtivo()); } catch (e) { return aviso('Não foi possível agendar o teste'); }
  alert('Teste marcado para daqui a 1 minuto.\n\nFeche o app (pode tirar da lista de apps recentes) e bloqueie a tela.\n\nSe o alerta não chegar, toque em "Bateria" nesta tela e libere o app.');
};
acoes.ajustesSom = () => { try { app.nativo.abrirAjustesSom(forteAtivo()); } catch (e) { aviso('Atualize o APK para usar esta opção'); } };
function bateriaItem() {
  let livre = null; try { livre = app.nativo && typeof app.nativo.bateriaLivre === 'function' ? app.nativo.bateriaLivre() : null; } catch (e) { livre = null; }
  if (livre === null) return '';
  return `<div class="item">${ic('zap')}<div class="grow"><div class="t">Bateria</div><div class="meta">${livre ? 'Sem restrição: os alertas podem tocar com o app fechado' : 'Restrita: o Android pode atrasar ou cancelar os alertas com o app fechado'}</div></div>${livre ? '' : '<button class="chip on" data-act="liberarBateria">Liberar</button>'}</div>`;
}
acoes.liberarBateria = () => { try { app.nativo.pedirBateria(); } catch (e) { /* ignora */ } };
aoMudar.push(el => {
  const k = el.dataset && el.dataset.cfg;
  if (k === 'feriados' || k === 'somForte' || k === 'semanaDomingo' || k === 'ofertarEnvio') { app.db.cfg[k] = el.checked; salvar(); app.render(); aviso(el.checked ? 'Ativado' : 'Desativado'); }
});
aoMudar.push(el => { if (el.dataset && el.dataset.cfg === 'discreto') { app.db.cfg.discreto = el.checked; salvar(); aviso(el.checked ? 'Modo discreto ativado' : 'Modo discreto desativado'); } });

const INTERVALOS_ATRASO = { 30: 'A cada 30 min', 60: 'A cada 1 hora', 120: 'A cada 2 horas', 180: 'A cada 3 horas', 240: 'A cada 4 horas', 360: 'A cada 6 horas' };
function textoAtraso(c) {
  if (!c || !c.ativo) return 'Desligado';
  return `${(INTERVALOS_ATRASO[c.intervalo] || 'A cada ' + c.intervalo + ' min')}, das ${c.de} às ${c.ate}, enquanto houver tarefa com prazo vencido`;
}
acoes.cfgAtraso = () => {
  const c = app.db.cfg.atraso;
  abrirFolha(cabecalho('Tarefas atrasadas') + `<form data-form="cfgAtraso"><p class="note top">Quando uma tarefa passa do dia do prazo sem ser concluída, o app avisa com som de tempos em tempos, até você concluir, adiar ou cancelar a tarefa.</p>
  <div class="f sec"><div class="item"><div class="grow"><div class="t">Avisar tarefas atrasadas</div></div><label class="tog"><input type="checkbox" name="ativo" ${c.ativo ? 'checked' : ''}><span></span></label></div></div>
  <div class="f"><label class="l">Frequência</label><select class="in" name="intervalo">${Object.entries(INTERVALOS_ATRASO).map(([k, v]) => `<option value="${k}" ${String(c.intervalo) === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
  <div class="f g2"><div><label class="l">A partir de</label><input class="in" type="time" name="de" value="${c.de}" required></div><div><label class="l">Até</label><input class="in" type="time" name="ate" value="${c.ate}" required></div></div>
  <div class="hint">Fora desse horário o app não avisa (para não tocar de madrugada).</div>
  <div class="btns"><button class="btn pri" type="submit">Salvar</button></div></form>`);
};
forms.cfgAtraso = f => {
  if (!f.de.value || !f.ate.value || f.ate.value < f.de.value) return aviso('Confira o horário: o fim precisa ser depois do início');
  app.db.cfg.atraso = { ativo: f.ativo.checked, intervalo: Number(f.intervalo.value), de: f.de.value, ate: f.ate.value };
  salvar(); fecharFolha(); app.render(); aviso('Salvo');
  if (f.ativo.checked) pedirPermissao(true);
};
const OBRIG = { servico: 'Serviço na agenda', servicoTarefa: 'Serviço nas tarefas', termino: 'Horário de término', local: 'Local' };
function textoObrig(o) { const l = Object.entries(OBRIG).filter(([k]) => o && o[k]).map(([, v]) => v.split(' (')[0]); return l.length ? l.join(' · ') : 'Nenhum além de título, data e horário'; }
acoes.cfgObrig = () => {
  const o = app.db.cfg.obrig || {};
  abrirFolha(cabecalho('Campos obrigatórios') + `<form data-form="cfgObrig"><p class="note top">Ao salvar, o app não deixa passar sem estes campos. Eles aparecem com <span class="obr">*</span> no formulário.</p>
  <div class="sec">${Object.entries(OBRIG).map(([k, v]) => `<div class="item"><div class="grow"><div class="t">${v}</div></div><label class="tog"><input type="checkbox" name="${k}" ${o[k] ? 'checked' : ''}><span></span></label></div>`).join('')}</div>
  <p class="note">Título (ou paciente), data e horário de início já são sempre obrigatórios.</p>
  <div class="btns"><button class="btn pri" type="submit">Salvar</button></div></form>`);
};
forms.cfgObrig = f => {
  app.db.cfg.obrig = Object.fromEntries(Object.keys(OBRIG).map(k => [k, f[k].checked]));
  salvar(); fecharFolha(); app.render(); aviso('Salvo');
};
acoes.lembretesPadrao = () => {
  const lp = app.db.cfg.lembretePadrao;
  const sel = (k, n) => `<div class="f"><label class="l">${n}</label><select class="in" name="${k}">${Object.entries(LEMB).map(([v, t]) => `<option value="${v}" ${String(lp[k]) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`;
  abrirFolha(cabecalho('Lembrete padrão') + `<form data-form="lembretesPadrao"><p class="note top">Valor que já vem escolhido ao criar cada tipo de item. Você pode mudar em cada um.</p>
  ${Object.entries(TIPO).map(([k, n]) => sel(k, n)).join('')}${sel('tarefa', 'Tarefa (com prazo e horário)')}
  <div class="btns"><button class="btn pri" type="submit">Salvar</button></div></form>`);
};
forms.lembretesPadrao = f => { for (const k of ['atendimento', 'compromisso', 'atividade', 'tarefa']) app.db.cfg.lembretePadrao[k] = Number(f[k].value); salvar(); fecharFolha(); app.render(); aviso('Salvo'); };

export function formNome() {
  const boas = app.db.cfg.boas;
  abrirFolha(cabecalho(boas ? 'Seu nome' : 'Bem-vindo(a)!', boas ? '' : ' ') + `
  ${!boas ? `<p class="note top big">Esta é a sua agenda pessoal. Tudo o que você registrar fica guardado <b>só neste aparelho</b>.</p>` : ''}
  <form data-form="nome"><div class="f"><label class="l">Como quer ser chamado(a)?</label><input class="in" name="nome" value="${esc(app.db.nome)}" placeholder="Seu nome" maxlength="30"></div>
  ${!boas ? `<p class="note">Depois, em <b>Mais › Serviços</b>, crie as frentes que quiser organizar (há sugestões prontas), cada uma com sua cor.</p>` : ''}
  <div class="btns"><button class="btn pri" type="submit">${boas ? 'Salvar' : 'Começar'}</button></div></form>`);
}
acoes.nome = formNome;

// ---------- minha conta (fica só no aparelho: serve para enviar o backup ao seu e-mail) ----------
function textoBackup(cfg) {
  const d = diasSemBackup(cfg), para = cfg.backup.email ? 'Para ' + cfg.backup.email : 'Cadastre seu e-mail em Minha conta';
  return para + ' · ' + (d === null ? 'nenhum backup ainda' : d === 0 ? 'último backup hoje' : d === 1 ? 'último backup ontem' : `último backup há ${d} dias`);
}
acoes.conta = () => {
  const b = app.db.cfg.backup;
  abrirFolha(cabecalho('Minha conta') + `<form data-form="conta">
  <div class="f"><label class="l">Nome</label><input class="in" name="nome" value="${esc(app.db.nome)}" placeholder="Como quer ser chamado(a)" maxlength="30"></div>
  <div class="f"><label class="l">E-mail</label><input class="in" type="email" name="email" value="${esc(b.email)}" placeholder="seuemail@gmail.com" maxlength="80" autocomplete="email"><div class="hint">É para onde o backup da agenda é enviado. Fica guardado só neste aparelho.</div></div>
  <div class="f sec"><div class="item"><div class="grow"><div class="t">Lembrete semanal de backup</div><div class="meta">Avisa quando passar 7 dias sem backup</div></div><label class="tog"><input type="checkbox" name="lembrete" ${b.lembrete ? 'checked' : ''}><span></span></label></div></div>
  <div class="btns"><button class="btn pri" type="submit">Salvar</button></div></form>`);
};
forms.conta = f => {
  const email = f.email.value.trim();
  if (email && !emailValido(email)) return aviso('Confira o e-mail');
  app.db.nome = f.nome.value.trim();
  Object.assign(app.db.cfg.backup, { email, lembrete: f.lembrete.checked });
  salvar(); fecharFolha(); app.render(); aviso('Salvo');
};
// ---------- sincronização entre aparelhos (celular ↔ computador) ----------
const haQuanto = ms => { const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? 'agora há pouco' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} dia(s)`; };
function itemSync() {
  const web = !!app.web, podeAqui = web || transporteNativoDisponivel();
  if (!podeAqui) return app.nativo ? `<div class="item">${ic('rep')}<div class="grow"><div class="t">Sincronizar aparelhos</div><div class="meta">Atualize o APK para usar</div></div></div>` : '';
  if (!web && !driveConectado()) return `<div class="item">${ic('rep')}<div class="grow"><div class="t">Sincronizar aparelhos</div><div class="meta">Conecte o Google Drive (logo abaixo) para ligar</div></div></div>`;
  if (web && !webConectado()) return `<div class="item">${ic('rep')}<div class="grow"><div class="t">Sincronizar aparelhos</div><div class="meta">${temSenha() ? 'Desconectado do Google (a conexão vale por 1 hora)' : 'Entre com a conta Google conectada no celular'}</div></div><button class="chip on" data-act="webEntrar">${temSenha() ? 'Conectar' : 'Entrar com Google'}</button></div>${temSenha() ? '<button class="item" data-act="syncDesligar"><div class="grow"><div class="t">Desligar a sincronização neste aparelho</div></div></button>' : ''}`;
  if (!temSenha()) {
    const pedir = estadoSync.fase === 'senha';
    return `<div class="item">${ic('rep')}<div class="grow"><div class="t">Sincronizar aparelhos</div><div class="meta">${pedir ? esc(estadoSync.msg) : 'Mesma agenda no celular e no computador, criptografada no seu Drive'}</div></div><button class="chip on" data-act="syncAtivar">${pedir ? 'Digitar senha' : 'Ligar'}</button></div>`;
  }
  const f = estadoSync.fase;
  const meta = f === 'sincronizando' ? 'Sincronizando…' : f === 'ok' || (f === 'desligada' && estadoSync.ultimo) ? `Em dia · ${haQuanto(estadoSync.ultimo)} · criptografado` : esc(estadoSync.msg || 'Ligada');
  return `<div class="item">${ic('rep')}<div class="grow"><div class="t">Sincronizar aparelhos</div><div class="meta">${meta}</div></div><button class="chip" data-act="syncAgora">Agora</button></div>
   <button class="item" data-act="syncDesligar"><div class="grow"><div class="t">Desligar a sincronização neste aparelho</div></div></button>`;
}
acoes.syncAtivar = () => {
  const primeira = estadoSync.fase !== 'senha';
  abrirFolha(cabecalho('Sincronização') + `<form data-form="syncSenha">
  <p class="note top">A agenda, os pacientes e as evoluções vão para o seu Google Drive <b>criptografados</b> com uma senha sua. Sem ela, ninguém consegue ler os dados, nem mesmo com acesso ao seu Drive.</p>
  <div class="f"><label class="l">Senha de sincronização</label><input class="in" type="password" name="senha" minlength="8" maxlength="100" autocomplete="new-password" required autofocus></div>
  <div class="f"><label class="l">Repita a senha</label><input class="in" type="password" name="senha2" minlength="8" maxlength="100" autocomplete="new-password" required></div>
  <div class="hint">Use a <b>mesma senha</b> em todos os aparelhos (celular e computador). Mínimo de 8 caracteres.</div>
  <div class="banner">${ic('alert')}<span>Guarde esta senha. Se esquecê-la, os dados de cada aparelho continuam lá, mas a cópia do Drive não pode ser aberta e precisa ser refeita.</span></div>
  <div class="btns"><button class="btn pri" type="submit">${primeira ? 'Ligar a sincronização' : 'Confirmar'}</button></div></form>`);
};
forms.syncSenha = async f => {
  const s1 = f.senha.value, s2 = f.senha2.value;
  if (s1.length < 8) return aviso('A senha precisa ter pelo menos 8 caracteres');
  if (s1 !== s2) return aviso('As duas senhas não são iguais');
  const b = f.querySelector('[type=submit]'); b.disabled = true; b.textContent = 'Sincronizando…';
  const r = await ativarSync(s1);
  b.disabled = false; b.textContent = 'Tentar de novo';
  if (!r.ok) return aviso(r.msg);
  fecharFolha(); app.render(); aviso(r.msg);
  if (app.web && !temPin()) setTimeout(() => { if (confirm('Quer proteger a agenda deste computador com um PIN? (recomendado)')) acoes.webPin(); }, 900);
};
acoes.webPin = () => {
  abrirFolha(cabecalho('Bloqueio com PIN') + `<form data-form="webPin"><p class="note top">O EasyDay deste computador tranca sozinho depois de 5 minutos sem uso e ao abrir. Para destrancar, digite o PIN.</p>
  <div class="f g2"><div><label class="l">Novo PIN</label><input class="in" name="p1" type="password" inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8" autocomplete="new-password" required autofocus></div><div><label class="l">Repita</label><input class="in" name="p2" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password" required></div></div>
  <div class="hint">De 4 a 8 números.</div>
  <div class="btns"><button class="btn pri" type="submit">${temPin() ? 'Trocar PIN' : 'Ligar bloqueio'}</button></div>
  ${temPin() ? '<div class="btns"><button class="btn" type="button" data-act="webPinTirar">Desligar o bloqueio</button></div>' : ''}</form>`);
};
forms.webPin = async f => {
  if (!/^\d{4,8}$/.test(f.p1.value)) return aviso('Use de 4 a 8 números');
  if (f.p1.value !== f.p2.value) return aviso('Os dois PINs não são iguais');
  await definirPin(f.p1.value); fecharFolha(); app.render(); aviso('Bloqueio com PIN ligado');
};
acoes.webPinTirar = async () => { await definirPin(''); fecharFolha(); app.render(); aviso('Bloqueio desligado'); };
acoes.syncAgora = async () => { aviso('Sincronizando…'); const ok = await sincronizar(); aviso(ok ? 'Tudo em dia' : (estadoSync.msg || 'Não foi possível agora')); if (app.st.tab === 'mais') app.render(); };
acoes.syncDesligar = () => {
  if (!confirm('Desligar a sincronização neste aparelho? Os dados daqui continuam, mas deixam de ir e vir do Drive.')) return;
  desativarSync(); app.render(); aviso('Sincronização desligada neste aparelho');
};

// ---------- backup automático no Google Drive (APK) ----------
const temDrive = () => !!(app.nativo && typeof app.nativo.conectarDrive === 'function');
const driveConectado = () => { try { return temDrive() && app.nativo.driveConectado(); } catch (e) { return false; } };
let enviandoDrive = false;
function itemDrive(b) {
  if (!temDrive()) return '';
  if (!driveConectado()) return `<div class="item">${ic('save')}<div class="grow"><div class="t">Google Drive</div><div class="meta">${b.driveErro ? esc(b.driveErro) : 'Conecte uma vez e o backup vai sozinho para o seu Drive a cada 7 dias'}</div></div><button class="chip on" data-act="conectarDrive">Conectar</button></div>`;
  const d = b.driveUltimo ? Math.floor((Date.now() - b.driveUltimo) / 864e5) : null;
  return `<div class="item">${ic('save')}<div class="grow"><div class="t">Google Drive</div><div class="meta">Conectado · ${enviandoDrive ? 'Enviando…' : d === null ? 'Ainda não enviou' : d === 0 ? 'Último envio hoje' : `Último envio há ${d} dia${d > 1 ? 's' : ''}`} · pasta “EasyDay” no seu Drive · guarda os 8 últimos</div></div><button class="chip" data-act="enviarDriveAgora">Enviar agora</button></div>
   <button class="item" data-act="desconectarDrive"><div class="grow"><div class="t">Desconectar o Google Drive</div></div></button>`;
}
/** Ao abrir o app: se está conectado e passaram 7 dias, envia o backup ao Drive em segundo plano. */
export async function backupDrive(forcar) {
  const b = app.db.cfg.backup; if (!b || enviandoDrive || !driveConectado()) return;
  if (!forcar && b.driveUltimo && Date.now() - b.driveUltimo < 7 * 864e5) return;
  enviandoDrive = true;
  try { app.nativo.enviarDrive('easyday-backup-' + today() + '.json', await conteudoBackup()); } catch (e) { enviandoDrive = false; }
  window.forcarAvisoDrive = !!forcar;
}
window.aoEnviarDrive = (ok, msg) => {
  enviandoDrive = false;
  const b = app.db.cfg.backup;
  if (ok) { b.driveUltimo = Date.now(); b.ultimo = Date.now(); b.driveErro = ''; salvar(); if (window.forcarAvisoDrive) aviso('Backup enviado ao Google Drive'); }
  else if (msg === 'reconectar') { b.driveErro = 'A conexão expirou. Toque em Conectar de novo.'; salvar(); aviso('Reconecte o Google Drive em Mais › Backup'); }
  else if (window.forcarAvisoDrive) aviso(msg || 'Não foi possível enviar agora');
  if (app.st.tab === 'mais') app.render();
};
window.aoConectarDrive = (ok, msg) => {
  const b = app.db.cfg.backup;
  if (ok) { b.driveErro = ''; salvar(); aviso('Google Drive conectado'); backupDrive(true); }
  else if (msg) { b.driveErro = ''; alert(msg); }
  app.render();
};
acoes.conectarDrive = () => { try { app.nativo.conectarDrive(); } catch (e) { aviso('Atualize o APK para usar o Drive'); } };
acoes.enviarDriveAgora = () => { backupDrive(true); app.render(); };
acoes.desconectarDrive = () => {
  if (!confirm('Desconectar o Google Drive? Os backups já enviados continuam no seu Drive.')) return;
  try { app.nativo.desconectarDrive(); } catch (e) { /* ignora */ }
  app.render();
};

// ---------- backup automático a cada 7 dias (APK): grava numa pasta do celular escolhida uma vez ----------
const temPonteAuto = () => !!(app.nativo && typeof app.nativo.salvarNaPasta === 'function');
function itemAuto(b) {
  if (!temPonteAuto()) return '';
  let pasta = ''; try { pasta = app.nativo.pastaBackupNome() || ''; } catch (e) { pasta = ''; }
  const d = b.autoUltimo ? Math.floor((Date.now() - b.autoUltimo) / 864e5) : null;
  const meta = !b.auto || !pasta ? 'Desligado · escolha uma pasta do celular uma vez e o app salva sozinho'
    : `Pasta “${esc(pasta)}” · ${d === null ? 'ainda não salvou' : d === 0 ? 'salvo hoje' : `salvo há ${d} dia${d > 1 ? 's' : ''}`} · guarda as 4 últimas`;
  return `<div class="item">${ic('hist')}<div class="grow"><div class="t">Salvar sozinho a cada 7 dias</div><div class="meta">${meta}</div></div><label class="tog"><input type="checkbox" data-cfg="backupAuto" ${b.auto && pasta ? 'checked' : ''}><span></span></label></div>
   ${b.auto && pasta ? `<button class="item" data-act="trocarPasta"><div class="grow"><div class="t">Trocar pasta</div></div>${ic('r')}</button>` : ''}`;
}
/** Chamado ao abrir o app: se passaram 7 dias, grava a cópia na pasta escolhida. */
export async function backupAutomatico(forcar) {
  const b = app.db.cfg.backup; if (!b || !b.auto || !temPonteAuto()) return;
  if (!forcar && b.autoUltimo && Date.now() - b.autoUltimo < 7 * 864e5) return;
  let ok = false;
  try { ok = app.nativo.salvarNaPasta('easyday-auto-' + today() + '.json', await conteudoBackup()); } catch (e) { ok = false; }
  if (ok) { b.autoUltimo = Date.now(); salvar(); if (forcar) aviso('Backup salvo na pasta'); }
  else if (forcar) aviso('Não foi possível salvar na pasta. Escolha outra.');
}
window.aoEscolherPasta = ok => {
  if (!ok) { app.db.cfg.backup.auto = false; salvar(); app.render(); return; }
  app.db.cfg.backup.auto = true; backupAutomatico(true); app.render();
};
acoes.trocarPasta = () => { try { app.nativo.escolherPastaBackup(); } catch (e) { /* ignora */ } };
aoMudar.push(el => {
  if (!el.dataset || el.dataset.cfg !== 'backupAuto') return;
  if (el.checked) { el.checked = false; aviso('Escolha a pasta onde salvar'); acoes.trocarPasta(); }
  else { app.db.cfg.backup.auto = false; salvar(); app.render(); }
});
const marcarBackup = () => { app.db.cfg.backup.ultimo = Date.now(); salvar(); };
acoes.enviarBackup = async () => {
  const b = app.db.cfg.backup;
  if (!b.email) { aviso('Cadastre seu e-mail primeiro'); acoes.conta(); return; }
  const nome = 'easyday-backup-' + today() + '.json';
  const assunto = 'Backup EasyDay ' + today().split('-').reverse().join('/');
  const texto = 'Backup da agenda EasyDay em anexo. Para restaurar: baixe o arquivo e, no app, use Mais › Restaurar de arquivo.';
  marcarBackup();
  const json = await conteudoBackup();
  if (app.nativo) {
    try {
      if (typeof app.nativo.enviarArquivo === 'function') app.nativo.enviarArquivo(nome, json, b.email, assunto, texto);
      else { app.nativo.salvarArquivo(nome, json); aviso('Atualize o APK para enviar direto por e-mail'); }
    } catch (e) { aviso('Não foi possível enviar'); }
    app.render(); return;
  }
  const arq = new File([json], nome, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [arq] })) {
      await navigator.share({ files: [arq], title: assunto, text: texto + ' (Envie para: ' + b.email + ')' });
      app.render(); return;
    }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  // computador: baixa o arquivo e abre o e-mail já endereçado (o anexo é colocado à mão)
  acoes.exportar(true);
  location.href = `mailto:${encodeURIComponent(b.email)}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(texto + '\n\n(Anexe o arquivo ' + nome + ', que acabou de ser baixado.)')}`;
};
forms.nome = f => { app.db.nome = f.nome.value.trim(); app.db.cfg.boas = true; salvar(); fecharFolha(); app.render(); };

// ---------- backup ----------
acoes.exportar = async (silencioso) => {
  marcarBackup();
  const nome = 'easyday-backup-' + today() + '.json', json = await conteudoBackup();
  if (app.nativo) { try { app.nativo.salvarArquivo(nome, json); } catch (e) { aviso('Não foi possível exportar'); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = nome;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); if (silencioso !== true) aviso('Backup gerado');
};
acoes.importar = () => $('#arquivoImport').click();
export async function importarArquivo(file) {
  const txt = await file.text();
  let d; try { d = JSON.parse(txt); } catch (e) { d = null; }
  if (ehEnvelope(d)) { d = await abrirBackupCifrado(d); if (!d) return; }
  if (!d || !d.v || !Array.isArray(d.eventos)) { alert('Este arquivo não é um backup válido do EasyDay.'); return; }
  const m = migrar(d);
  if (!confirm(`Restaurar backup com ${m.eventos.length} itens de agenda, ${m.tarefas.length} tarefas, ${m.pacientes.length} pacientes e ${m.servicos.length} serviços?\n\nOs dados atuais serão substituídos (uma cópia deles fica guardada em Cópias automáticas).`)) return;
  await substituirDados(m); app.render(); aviso('Backup restaurado');
}
acoes.copias = async () => {
  const cs = await listarCopias();
  const rot = c => c.chave.startsWith('dia-') ? 'Início do dia ' + c.chave.slice(4).split('-').reverse().join('/') : c.chave.startsWith('antes-restaurar') ? 'Antes de uma restauração' : c.chave === 'antes-da-versao-2' ? 'Dados da versão anterior do app' : c.chave;
  abrirFolha(cabecalho('Cópias automáticas') + `<p class="note top">O app guarda sozinho uma cópia por dia (das últimas 7 vezes em que foi aberto) e uma antes de cada restauração. Restaurar substitui os dados atuais, que também ficam guardados.</p>
  ${cs.length ? `<div class="sec">${cs.map(c => `<button class="item" data-act="copiaRestaurar" data-chave="${esc(c.chave)}">${ic('hist')}<div class="grow"><div class="t">${rot(c)}</div><div class="meta">${new Date(c.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · ${Math.max(1, Math.round(c.tam / 1024))} KB</div></div><span class="link">Restaurar</span></button>`).join('')}</div>` : '<div class="empty sm">Ainda não há cópias. A primeira é feita amanhã, ao abrir o app.</div>'}`);
};
acoes.copiaRestaurar = async el => {
  const d = await lerCopia(el.dataset.chave); if (!d) return aviso('Cópia não encontrada');
  if (!confirm(`Restaurar esta cópia (${d.eventos.length} itens de agenda, ${d.tarefas.length} tarefas)? Os dados atuais ficam guardados como cópia.`)) return;
  await substituirDados(d); fecharFolha(); app.render(); aviso('Cópia restaurada');
};
acoes.zerar = () => {
  if (!confirm('Apagar TODOS os dados desta agenda?')) return;
  if (!confirm('Tem certeza? Se não exportou um backup, os dados só poderão voltar pelas cópias automáticas.')) return;
  marcarDesfazer();
  substituirDados(Object.assign(novo(), { cfg: Object.assign(novo().cfg, { boas: true }) })).then(() => { app.st.filtro = ''; app.render(); aviso('Dados apagados', true); });
};
acoes.instalar = () => { if (instalacao.evento) { instalacao.evento.prompt(); instalacao.evento.userChoice.finally(() => { instalacao.evento = null; app.render(); }); } };
export { aberta };
