// Agenda: visões dia / semana / mês, cadastro, detalhe, remarcação, conflitos e exclusão.
import { $, esc, ic, uid, clone, today, addDays, parse, fmtLong, fmtShort, fmtRel, fmtDM, inicioSemanaTela, inicioMes, fimMes, addMeses, addMin, pad, DOW, MES, MES_LONGO, REP, LEMB, REP_LEMB, campoRepLemb, TIPO, STL, STL_GERAL, rotuloStatus, rotuloCampo, COM_PAC, norm, iniciais, feriado, textoFeriado } from './app-util.js';
import { app, salvar, servico, paciente, tocar, marcarDesfazer, registrarExclusao, evolucaoDaSessao, gravarEvolucao } from './app-dados.js';
import { ocorrencias, ocorrenciasDoDia, ocorrencia, chavesEmConflito, conflitosDe, evTitulo, passaFiltro, aberta, ordTarefa, atrasada, periodosDoDia, diaFechado, turnosDoDia, fechadosDe } from './app-regras.js';
import { faixaFechado } from './tela-fechado.js';
import { listaComExternos, qtdExternos } from './tela-google.js';
import { externosDoDia } from './app-gcal.js';
import { acoes, forms, telas, aoMudar, aoDigitar, abrirFolha, fecharFolha, cabecalho, aviso, chips, cartaoOcorrencia, linhaTarefa, vazio, opcoesServico, campoNovoServico, servicoDoForm, cabecalhoTela, corServico, abrirEnvio } from './app-ui.js';
import { pedirPermissao } from './app-notif.js';

const st = () => app.st;

// ---------- tela ----------
function tituloAgenda() {
  const d = st().dia;
  if (st().modo === 'semana') {
    const a = iniSem(d), b = addDays(a, 6), pa = parse(a), pb = parse(b);
    return pa.getMonth() === pb.getMonth() ? `${pa.getDate()} – ${pb.getDate()} de ${MES_LONGO[pb.getMonth()]}` : `${pa.getDate()} ${MES[pa.getMonth()]} – ${pb.getDate()} ${MES[pb.getMonth()]}`;
  }
  if (st().modo === 'mes') { const p = parse(d); return `${MES_LONGO[p.getMonth()]} de ${p.getFullYear()}`; }
  return fmtLong(d);
}
function render() {
  const modo = st().modo, d = st().dia, t0 = today();
  const seg = `<div class="seg modo">${[['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês']].map(([k, v]) => `<label><input type="radio" name="agModo" data-act="agModo" value="${k}" ${modo === k ? 'checked' : ''}><span>${v}</span></label>`).join('')}</div>`;
  const nav = `<div class="navrow"><button class="iconbtn sm" data-act="agNav" data-n="-1" aria-label="Anterior">${ic('l')}</button><button class="chip ${d === t0 && modo === 'dia' ? 'on' : ''}" data-act="agHoje">Hoje</button><button class="iconbtn sm" data-act="agNav" data-n="1" aria-label="Próximo">${ic('r')}</button>
  <label class="iconbtn sm" aria-label="Escolher data">${ic('cal')}<input type="date" id="agPular" value="${d}"></label></div>`;
  let corpo = '';
  if (modo === 'dia') corpo = vDia();
  else if (modo === 'semana') corpo = vSemana();
  else corpo = vMes();
  return `${cabecalhoTela('Agenda', tituloAgenda())}<div class="toolbar">${seg}${nav}</div>${chips()}${corpo}`;
}
const domingoPrimeiro = () => app.db.cfg.semanaDomingo !== false;
const iniSem = d => inicioSemanaTela(d, domingoPrimeiro());
const fer = day => feriado(day, app.db.cfg.feriados !== false);
const faixaFeriado = day => { const f = fer(day); return (f ? `<div class="fer-faixa ${f.facultativo ? 'fac' : ''}">${ic('cal')}<span>${textoFeriado(f)}</span></div>` : '') + faixaFechado(day); };
function faixaSemana() {
  const d = st().dia, t0 = today(), w0 = iniSem(d);
  const ocs = ocorrencias(w0, addDays(w0, 6));
  let h = '';
  for (let i = 0; i < 7; i++) {
    const day = addDays(w0, i), p = parse(day);
    const cs = [...new Set(ocs.filter(o => o.data === day).map(o => corServico(o.ev.servico)))].slice(0, 3);
    h += `<button class="d ${day === d ? 'sel' : ''} ${day === t0 ? 'hoje' : ''} ${fer(day) && !fer(day).facultativo ? 'fer' : ''} ${diaFechado(day) ? 'fech' : ''}" data-act="agDia" data-day="${day}"><span>${DOW[p.getDay()]}</span><b>${p.getDate()}</b><i class="dots">${cs.map(c => `<i style="--c:${c}"></i>`).join('')}</i></button>`;
  }
  return `<div class="days">${h}</div>`;
}
function listaDia(day, comTarefas = true) {
  const ocs = ocorrenciasDoDia(day), conf = chavesEmConflito(ocs);
  const ts = comTarefas ? app.db.tarefas.filter(t => aberta(t) && t.prazo === day && passaFiltro(t)).sort(ordTarefa) : [];
  let h = faixaFeriado(day);
  if (conf.size) h += `<div class="banner">${ic('alert')}<span>Há compromissos com <b>horários sobrepostos</b> neste dia.</span></div>`;
  const nx = qtdExternos(day);
  if (ocs.length || nx) h += `<div class="list">${listaComExternos(ocs, day, conf)}</div>`;
  if (ts.length) h += `<h2>Tarefas com prazo neste dia</h2><div class="list">${ts.map(linhaTarefa).join('')}</div>`;
  return { html: h, vazio: !ocs.length && !ts.length && !nx, n: ocs.length, nt: ts.length, fer: fer(day) || (periodosDoDia(day).length ? { nome: '' } : null), fech: diaFechado(day) };
}
function vDia() {
  const d = st().dia, t0 = today();
  const l = listaDia(d);
  const atrasadas = d === t0 ? app.db.tarefas.filter(t => atrasada(t, t0) && passaFiltro(t)).length : 0;
  return `${faixaSemana()}
  ${atrasadas ? `<button class="banner" data-act="irTarefasAtrasadas">${ic('alert')}<span>Você tem <b>${atrasadas}</b> tarefa${atrasadas > 1 ? 's' : ''} atrasada${atrasadas > 1 ? 's' : ''}</span></button>` : ''}
  ${l.vazio ? faixaFeriado(d) + (l.fech ? '' : vazio(l.fer ? 'Sem compromissos' : 'Dia livre', 'Toque no + para marcar um compromisso, atendimento ou tarefa.')) : l.html + `<div class="btns"><button class="btn" data-act="enviarDia" data-day="${d}">${ic('send')}Enviar agenda do dia</button></div>`}
  ${l.fech ? '' : `<button class="link fech-link" data-act="fechadoNovo" data-day="${d}">${ic('lock')}Fechar a agenda neste dia</button>`}`;
}
const telaLarga = () => matchMedia('(min-width:1100px)').matches;
/** Semana em grade de horários (computador): 7 colunas, compromissos posicionados pelo horário. */
function vSemanaGrade() {
  const w0 = iniSem(st().dia), t0 = today(), dias = [...Array(7)].map((_, i) => addDays(w0, i));
  const ocs = ocorrencias(w0, addDays(w0, 6)).filter(o => !o.skip), conf = chavesEmConflito(ocs);
  const mins = s => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
  let h0 = 7, h1 = 19;
  for (const o of ocs) { h0 = Math.min(h0, Math.floor(mins(o.ini) / 60)); h1 = Math.max(h1, Math.ceil(mins(o.fim || addMin(o.ini, 60)) / 60)); }
  const PX = 76, alt = (h1 - h0) * PX;
  const cab = dias.map(d => { const p = parse(d), f = fer(d), nt = app.db.tarefas.filter(t => aberta(t) && t.prazo === d && passaFiltro(t)).length;
    return `<button class="sg-dia ${d === t0 ? 'hoje' : ''} ${f && !f.facultativo ? 'fer' : ''}" data-act="agAbrirDia" data-day="${d}"><small>${DOW[p.getDay()]}</small><b>${p.getDate()}</b>${diaFechado(d) ? `<i class="sg-fer fech" title="${esc(diaFechado(d).motivo || 'Agenda fechada')}">${ic('lock')}${esc(diaFechado(d).motivo || 'fechado')}</i>` : f ? `<i class="sg-fer" title="${esc(f.nome)}">${esc(f.facultativo ? 'facultativo' : 'feriado')}</i>` : ''}${nt ? `<i class="sg-t">${nt} tarefa${nt > 1 ? 's' : ''}</i>` : ''}</button>`; }).join('');
  const cols = dias.map(d => {
    const os = ocs.filter(o => o.data === d).sort((a, b) => a.ini.localeCompare(b.ini));
    // compromissos que se sobrepõem ficam lado a lado
    const fins = []; const pos = os.map(o => { const a = mins(o.ini), b = Math.max(a + 20, mins(o.fim || addMin(o.ini, 60))); let k = fins.findIndex(f => f <= a); if (k < 0) { k = fins.length; fins.push(b); } else fins[k] = b; return { o, a, b, k }; });
    const nk = Math.max(1, fins.length);
    const evs = pos.map(({ o, a, b, k }) => { const c = corServico(o.ev.servico), top = (a - h0 * 60) / 60 * PX, hh = Math.max(20, (b - a) / 60 * PX - 2);
      return `<button class="sg-ev ${hh < 42 ? 'curto' : ''} ${o.status === 'realizado' ? 'feito' : ''} ${o.status === 'desmarcou' || o.status === 'faltou' || o.status === 'naofeito' ? 'off' : ''} ${conf.has(o.chave) ? 'conf' : ''}" style="--c:${c};top:${top}px;height:${hh}px;left:calc(${k * 100 / nk}% + 3px);width:calc(${100 / nk}% - 6px)" data-act="ocorrencia" data-id="${o.ev.id}" data-orig="${o.orig}" title="${esc(evTitulo(o.ev))} · ${o.ini}${o.fim ? '–' + o.fim : ''}"><b>${esc(evTitulo(o.ev))}</b><span>${hh < 42 ? o.ini : o.ini + (o.fim ? '–' + o.fim : '')}</span></button>`; }).join('');
    const agora = d === t0 ? (() => { const n = new Date(), m = n.getHours() * 60 + n.getMinutes(); return m >= h0 * 60 && m <= h1 * 60 ? `<i class="sg-agora" style="top:${(m - h0 * 60) / 60 * PX}px"></i>` : ''; })() : '';
    // fora do horário de atendimento (cinza) e períodos fechados (listrado)
    const y = m => (m - h0 * 60) / 60 * PX, faixa = (a, b, cls, tit, rot) => b > a ? `<i class="sg-fech ${cls}" style="top:${y(a)}px;height:${y(b) - y(a)}px"${tit ? ` title="${esc(tit)}"` : ''}>${cls === 'bloq' && y(b) - y(a) > 40 ? `<span>${ic('lock')}${esc(rot || tit)}</span>` : ''}</i>` : '';
    let fundo = '';
    const ts = turnosDoDia(d);
    if (ts) { let c = h0 * 60; for (const t of ts) { fundo += faixa(c, Math.min(mins(t.ini), h1 * 60), 'fora'); c = Math.max(c, mins(t.fim)); } fundo += faixa(c, h1 * 60, 'fora'); }
    for (const p of periodosDoDia(d)) fundo += p.diaTodo ? faixa(h0 * 60, h1 * 60, 'bloq', p.motivo || 'Agenda fechada') : faixa(Math.max(h0 * 60, mins(p.ini)), Math.min(h1 * 60, mins(p.fim)), 'bloq', (p.motivo || 'Fechado') + ' ' + p.ini + '–' + p.fim, p.motivo || 'Fechado');
    return `<div class="sg-col ${d === t0 ? 'hoje' : ''}" data-day="${d}">${fundo}${evs}${agora}</div>`;
  }).join('');
  const horas = [...Array(h1 - h0 + 1)].map((_, i) => `<span style="top:${i * PX}px">${pad(h0 + i)}:00</span>${i < h1 - h0 ? `<span class="meia" style="top:${i * PX + PX / 2}px">${pad(h0 + i)}:30</span>` : ''}`).join('');
  const linhas = [...Array(h1 - h0)].map((_, i) => `<i style="top:${i * PX}px"></i><i class="meia" style="top:${i * PX + PX / 2}px"></i>`).join('');
  return `${seletorSemana('grade')}<div class="sg card"><div class="sg-cab"><span></span>${cab}</div><div class="sg-corpo" style="height:${alt}px"><div class="sg-horas">${horas}</div><div class="sg-linhas">${linhas}</div>${cols}</div></div>`;
}
// ---------- semana no computador: "por horário" (grade) ou "em lista" (colunas com os compromissos em sequência) ----------
const K_SEMANA = 'easyday.semanaVisao';
const visaoSemana = () => { try { return localStorage.getItem(K_SEMANA) || 'grade'; } catch (e) { return 'grade'; } };
const seletorSemana = atual => `<div class="sg-modo"><button class="chip ${atual === 'grade' ? 'on' : ''}" data-act="sgVisao" data-v="grade">${ic('clock')}Por horário</button><button class="chip ${atual === 'lista' ? 'on' : ''}" data-act="sgVisao" data-v="lista">${ic('layers')}Em lista</button></div>`;
acoes.sgVisao = el => { try { localStorage.setItem(K_SEMANA, el.dataset.v); } catch (e) { /* ignora */ } app.render(); };
/** Semana em 7 colunas, cada uma com os compromissos do dia em ordem, sem escala de horas (bom para horários quebrados). */
function vSemanaColunas() {
  const w0 = iniSem(st().dia), t0 = today(), dias = [...Array(7)].map((_, i) => addDays(w0, i));
  const ocs = ocorrencias(w0, addDays(w0, 6)).filter(o => !o.skip), conf = chavesEmConflito(ocs);
  const col = d => {
    const p = parse(d), f = fer(d), os = ocs.filter(o => o.data === d).sort((a, b) => a.ini.localeCompare(b.ini));
    const ts = app.db.tarefas.filter(t => aberta(t) && t.prazo === d && passaFiltro(t)).sort(ordTarefa);
    return `<div class="sl-col ${d === t0 ? 'hoje' : ''}"><button class="sg-dia ${d === t0 ? 'hoje' : ''} ${f && !f.facultativo ? 'fer' : ''}" data-act="agAbrirDia" data-day="${d}"><small>${DOW[p.getDay()]}</small><b>${p.getDate()}</b>${f ? `<i class="sg-fer">${esc(f.facultativo ? 'facultativo' : 'feriado')}</i>` : ''}<i>${os.length ? os.length + ' compr.' : diaFechado(d) ? 'fechado' : 'livre'}</i></button>
    <div class="sl-itens">${periodosDoDia(d).map(p => `<button class="sl-fech" data-act="fechadoEditar" data-id="${p.id}">${ic('lock')}<span>${p.diaTodo ? 'Dia todo' : p.ini + '–' + p.fim}</span><b>${esc(p.motivo || 'Agenda fechada')}</b></button>`).join('')}${os.map(o => `<button class="sl-ev ${o.status === 'realizado' ? 'feito' : ''} ${o.status === 'desmarcou' || o.status === 'faltou' || o.status === 'naofeito' ? 'off' : ''} ${conf.has(o.chave) ? 'conf' : ''}" style="--c:${corServico(o.ev.servico)}" data-act="ocorrencia" data-id="${o.ev.id}" data-orig="${o.orig}" title="${esc(evTitulo(o.ev))}"><span>${o.ini}${o.fim ? '–' + o.fim : ''}</span><b>${esc(evTitulo(o.ev))}</b></button>`).join('')}
    ${ts.map(t => `<button class="sl-ev tarefa" data-act="tarefa" data-id="${t.id}"><span>${t.hora ? 'até ' + t.hora : 'tarefa'}</span><b>${esc(t.titulo)}</b></button>`).join('')}</div></div>`;
  };
  return `${seletorSemana('lista')}<div class="sl card">${dias.map(col).join('')}</div>`;
}
function vSemana() {
  if (telaLarga()) return visaoSemana() === 'lista' ? vSemanaColunas() : vSemanaGrade();
  const w0 = iniSem(st().dia), t0 = today();
  let h = '';
  for (let i = 0; i < 7; i++) {
    const day = addDays(w0, i), l = listaDia(day);
    h += `<section class="wday ${day === t0 ? 'hoje' : ''}"><button class="wday-h" data-act="agAbrirDia" data-day="${day}"><b class="cap">${fmtShort(day)}${l.fech ? '<span class="fer fech">fechado</span>' : l.fer && l.fer.nome ? `<span class="fer">${l.fer.facultativo ? 'facultativo' : 'feriado'}</span>` : ''}</b><span>${l.n || l.nt ? [l.n ? l.n + ' compr.' : '', l.nt ? l.nt + ' tarefa' + (l.nt > 1 ? 's' : '') : ''].filter(Boolean).join(' · ') : 'livre'}</span></button>${l.vazio && l.fer ? faixaFeriado(day) : l.html}</section>`;
  }
  return h;
}
function vMes() {
  const d = st().dia, t0 = today(), m0 = inicioMes(d), m1 = fimMes(d);
  const g0 = iniSem(m0), ocs = ocorrencias(g0, addDays(g0, 41));
  const prazo = {}; app.db.tarefas.filter(t => aberta(t) && t.prazo && passaFiltro(t)).forEach(t => { prazo[t.prazo] = (prazo[t.prazo] || 0) + 1; });
  let cel = '';
  for (let i = 0; i < 42; i++) {
    const day = addDays(g0, i);
    if (i === 35 && day > m1) break;
    const os = ocs.filter(o => o.data === day), cs = [...new Set(os.map(o => corServico(o.ev.servico)))].slice(0, 3);
    cel += `<button class="mc ${day.slice(0, 7) !== d.slice(0, 7) ? 'fora' : ''} ${day === d ? 'sel' : ''} ${day === t0 ? 'hoje' : ''} ${fer(day) && !fer(day).facultativo ? 'fer' : ''} ${diaFechado(day) ? 'fech' : ''}" data-act="agMesDia" data-day="${day}"><b>${parse(day).getDate()}</b>
    <i class="dots">${cs.map(c => `<i style="--c:${c}"></i>`).join('')}${(nx => nx ? '<i class="gx"></i>' : '')(day.slice(0, 7) === d.slice(0, 7) ? externosDoDia(day).length : 0)}</i>${os.length ? `<small>${os.length}</small>` : prazo[day] ? `<small class="tp">${prazo[day]}t</small>` : ''}
    <span class="mc-l">${os.filter(o => !o.skip).sort((a, b) => a.ini.localeCompare(b.ini)).slice(0, 3).map(o => `<em style="--c:${corServico(o.ev.servico)}">${o.ini} ${esc(evTitulo(o.ev))}</em>`).join('')}${os.length > 3 ? `<em class="mais">+${os.length - 3}</em>` : ''}</span></button>`;
  }
  const l = listaDia(d);
  return `<div class="mes card"><div class="mh">${(domingoPrimeiro() ? ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] : ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']).map(x => `<span>${x}</span>`).join('')}</div><div class="mg">${cel}</div></div>
  <h2 class="cap">${fmtLong(d)}</h2>${l.vazio ? faixaFeriado(d) + (l.fech ? '' : `<div class="empty sm">Nada marcado.</div>`) : l.html}`;
}
telas.agenda = { render, swipe: n => mover(n) };

function mover(n) {
  const m = st().modo;
  st().dia = m === 'mes' ? (() => { const x = addMeses(st().dia, n); const dd = Math.min(+st().dia.slice(8), +fimMes(x).slice(8)); return x.slice(0, 8) + pad(dd); })() : addDays(st().dia, m === 'semana' ? 7 * n : n);
  app.render();
}
acoes.agNav = el => mover(+el.dataset.n);
acoes.agHoje = () => { st().dia = today(); app.render(); };
acoes.agDia = el => { st().dia = el.dataset.day; app.render(); };
acoes.agMesDia = el => { st().dia = el.dataset.day; app.render(); };
acoes.agAbrirDia = el => { st().dia = el.dataset.day; st().modo = 'dia'; app.render(); scrollTo(0, 0); };
acoes.agModo = el => { st().modo = el.value; app.render(); };
acoes.irTarefasAtrasadas = () => { st().tab = 'tarefas'; st().tf.periodo = ''; st().tf.status = 'abertas'; app.render(); scrollTo(0, 0); };
acoes.abrirAgendaDia = (day) => { st().tab = 'agenda'; st().modo = 'dia'; st().dia = day; fecharFolha(); app.render(); scrollTo(0, 0); };
aoMudar.push(el => { if (el.id === 'agPular' && el.value) { st().dia = el.value; app.render(); } });

// ---------- formulário de compromisso ----------
function proxHorario(day) {
  if (day !== today()) return '08:00';
  const d = new Date(); let m = d.getHours() * 60 + d.getMinutes(); m = Math.ceil((m + 1) / 30) * 30; if (m > 23 * 60) m = 23 * 60;
  return pad(Math.floor(m / 60)) + ':' + pad(m % 60);
}
const durPadrao = tipo => tipo === 'atendimento' ? 40 : 60;

// ---------- paciente: busca por nome ou nº do prontuário ----------
const soDig = s => String(s || '').replace(/\D/g, '');
const rotuloPac = p => (app.db.cfg.discreto ? iniciais(p.nome) : p.nome) + (p.pront ? ' · Pront. ' + p.pront : '');
/** Pacientes cujo nome ou prontuário combinam com o texto digitado. */
export function acharPacientes(q, idAtual) {
  const n = norm(q), d = soDig(q);
  if (!n) return [];
  const ok = p => norm(p.nome).includes(n) || (p.pront && (norm(p.pront).includes(n) || (d.length >= 2 && soDig(p.pront).includes(d))));
  const pront = p => d && soDig(p.pront) === d ? 0 : norm(p.nome).startsWith(n) ? 1 : 2;
  return app.db.pacientes.filter(p => (p.ativo !== false || p.id === idAtual) && ok(p))
    .sort((a, b) => pront(a) - pront(b) || a.nome.localeCompare(b.nome, 'pt-BR')).slice(0, 6);
}
function mostrarSugestoes(f) {
  const box = f.querySelector('.sugest'), q = f.pacTxt.value.trim();
  if (!q) { box.innerHTML = ''; box.style.display = 'none'; return; }
  const ps = acharPacientes(q, f.pac.value);
  box.innerHTML = ps.map(p => `<button type="button" class="item" data-act="pacEscolher" data-id="${p.id}">${ic('user')}<div class="grow"><div class="t">${esc(app.db.cfg.discreto ? iniciais(p.nome) : p.nome)}</div><div class="meta">${[p.pront ? 'Prontuário ' + esc(p.pront) : '', p.ativo === false ? 'arquivado' : ''].filter(Boolean).join(' · ') || 'Sem prontuário cadastrado'}</div></div></button>`).join('')
    + `<button type="button" class="item" data-act="pacNovoAqui">${ic('plus')}<div class="grow"><div class="t">Cadastrar novo paciente</div><div class="meta">${ps.length ? 'Não é nenhum desses' : 'Nenhum paciente encontrado com “' + esc(q) + '”'}</div></div></button>`;
  box.style.display = 'block';
}
function preencherComPaciente(f, p) {
  if (!f.servico.value && p.servico) f.servico.value = p.servico;
}
aoDigitar.push(el => {
  if (el.name !== 'pacTxt' || !el.form) return;
  const f = el.form; f.pac.value = ''; f.querySelector('.pacnovo').style.display = 'none';
  mostrarSugestoes(f);
});
acoes.pacEscolher = el => {
  const f = el.closest('form'), p = paciente(el.dataset.id); if (!f || !p) return;
  f.pac.value = p.id; f.pacTxt.value = rotuloPac(p);
  const box = f.querySelector('.sugest'); box.innerHTML = ''; box.style.display = 'none';
  f.querySelector('.pacnovo').style.display = 'none';
  preencherComPaciente(f, p);
};
// Enter no campo do paciente: se só um combina, escolhe ele (em vez de enviar o formulário)
document.addEventListener('keydown', e => {
  const el = e.target; if (e.key !== 'Enter' || !el || el.name !== 'pacTxt' || !el.form) return;
  e.preventDefault();
  const bs = el.form.querySelectorAll('.sugest [data-act="pacEscolher"]');
  if (bs.length === 1) acoes.pacEscolher(bs[0]);
});
acoes.pacNovoAqui = el => {
  const f = el.closest('form'); if (!f) return;
  const q = f.pacTxt.value.trim(), box = f.querySelector('.sugest');
  box.innerHTML = ''; box.style.display = 'none';
  f.pac.value = '__novo';
  if (/^[\d.\-\/\s]+$/.test(q)) { f.pacPront.value = q; f.pacNovo.value = ''; } else { f.pacNovo.value = q; }
  f.querySelector('.pacnovo').style.display = 'block';
  (f.pacNovo.value ? f.pacPront : f.pacNovo).focus();
};
export function formEvento(base = {}) {
  const novo = !base.id, lp = app.db.cfg.lembretePadrao;
  const tipo0 = base.tipo || 'compromisso';
  const ev = Object.assign({ tipo: tipo0, titulo: '', servico: st().filtro || '', pac: '', data: st().dia, ini: '', fim: '', rep: 'nao', ate: '', lembrete: lp[tipo0] ?? 15, local: '', notas: '' }, base);
  if (!ev.ini) ev.ini = proxHorario(ev.data);
  if (!ev.fim && novo) ev.fim = addMin(ev.ini, durPadrao(ev.tipo));
  const p0 = ev.pac ? paciente(ev.pac) : null;
  if (novo && COM_PAC(ev.tipo) && p0 && !ev.servico && p0.servico) ev.servico = p0.servico;
  const ob = app.db.cfg.obrig || {};
  abrirFolha(cabecalho(novo ? 'Novo item na agenda' : 'Editar') + `
  <form data-form="evento" data-id="${ev.id || ''}" data-tipo="${ev.tipo}" data-rep="${ev.rep !== 'nao' ? 'sim' : 'nao'}" data-novo="${novo ? 1 : 0}">
  <div class="f seg">${Object.entries(TIPO).map(([k, v]) => `<label><input type="radio" name="tipo" value="${k}" ${ev.tipo === k ? 'checked' : ''}><span>${v}</span></label>`).join('')}</div>
  <div class="f so-at"><label class="l">Paciente</label><input type="hidden" name="pac" value="${esc(ev.pac || '')}">
  <input class="in" name="pacTxt" value="${p0 ? esc(rotuloPac(p0)) : ''}" placeholder="Digite o nome ou o nº do prontuário" autocomplete="off" maxlength="60" enterkeyhint="search">
  <div class="sec sugest" style="display:none"></div>
  <div class="pacnovo" style="display:none"><div class="hint">Novo paciente — fica salvo para as próximas vezes.</div>
  <div class="f"><label class="l">Nome</label><input class="in" name="pacNovo" placeholder="Nome, iniciais ou apelido" maxlength="60"></div>
  <div class="f g2"><div><label class="l">Nº do prontuário</label><input class="in" name="pacPront" inputmode="numeric" placeholder="Opcional" maxlength="30"></div><div><label class="l">Telefone</label><input class="in" type="tel" name="pacTel" placeholder="Opcional" maxlength="20"></div></div></div></div>
  <div class="f nao-at"><label class="l">Título</label><input class="in" name="titulo" value="${!COM_PAC(ev.tipo) ? esc(ev.titulo) : ''}" placeholder="Ex.: Reunião de equipe" maxlength="100"></div>
  <div class="f so-at"><label class="l">Observação</label><input class="in" name="tituloAt" value="${COM_PAC(ev.tipo) ? esc(ev.titulo) : ''}" placeholder="Observação curta (opcional)" maxlength="60"></div>
  <div class="f"><label class="l">${rotuloCampo('Serviço', ob.servico)}</label><select class="in" name="servico" data-novopara="servico">${opcoesServico(ev.servico)}</select></div>${campoNovoServico}
  <div class="f"><label class="l">Data</label><input class="in" type="date" name="data" value="${ev.data}" required></div>
  <div class="f g2"><div><label class="l">Início</label><input class="in" type="time" name="ini" value="${ev.ini}" required></div><div><label class="l">${rotuloCampo('Término', ob.termino)}</label><input class="in" type="time" name="fim" value="${ev.fim}" data-auto="${novo ? 1 : 0}"></div></div>
  <div class="f g2"><div><label class="l">Repetir</label><select class="in" name="rep">${Object.entries(REP).map(([k, v]) => `<option value="${k}" ${ev.rep === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
  <div><label class="l">Lembrete</label><select class="in" name="lembrete" data-auto="${novo ? 1 : 0}">${Object.entries(LEMB).map(([k, v]) => `<option value="${k}" ${String(ev.lembrete) === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div></div>
  ${campoRepLemb(ev.repLemb)}
  <div class="f so-rep"><label class="l">Repetir até (opcional)</label><input class="in" type="date" name="ate" value="${ev.ate || ''}"></div>
  <div class="f"><label class="l">${rotuloCampo('Local', ob.local)}</label><input class="in" name="local" value="${esc(ev.local)}" placeholder="${ob.local ? '' : 'Opcional'}" maxlength="100"></div>
  <div class="f"><label class="l">Anotações</label><textarea class="in" name="notas" placeholder="Opcional" maxlength="2000">${esc(ev.notas)}</textarea>
  <div class="hint so-at">Não registre informações clínicas aqui; o lugar delas é o prontuário.</div></div>
  ${!novo && ev.rep !== 'nao' ? '<p class="hint">As alterações valem para toda a série. Para mudar uma só sessão, use <b>Remarcar</b>.</p>' : ''}
  <div class="conflito" hidden></div>
  <div class="btns"><button class="btn pri" type="submit">Salvar</button></div></form>`);
}
aoMudar.push((el) => {
  const f = el.form; if (!f || f.dataset.form !== 'evento') return;
  if (f.dataset.ok) { delete f.dataset.ok; const c = f.querySelector('.conflito'); c.hidden = true; f.querySelector('[type=submit]').textContent = 'Salvar'; }
  if (el.name === 'tipo') {
    f.dataset.tipo = el.value;
    if (f.fim.dataset.auto === '1') f.fim.value = addMin(f.ini.value || '08:00', durPadrao(el.value));
    if (f.lembrete.dataset.auto === '1') f.lembrete.value = String(app.db.cfg.lembretePadrao[el.value] ?? 15);
  }
  if (el.name === 'lembrete') el.dataset.auto = '0';
  if (el.name === 'rep') f.dataset.rep = el.value !== 'nao' ? 'sim' : 'nao';
  if (el.name === 'ini' && f.fim.dataset.auto === '1' && el.value) f.fim.value = addMin(el.value, durPadrao(f.dataset.tipo));
  if (el.name === 'fim') el.dataset.auto = '0';
});
/** Mostra aviso de conflito no formulário; retorna true se deve parar para o usuário confirmar. */
export function checarConflito(f, cand, ignorarId) {
  if (f.dataset.ok) return false;
  const cs = conflitosDe(cand, ignorarId), fx = fechadosDe(cand);
  const mm = s => { const [a, b] = String(s || '0:0').split(':').map(Number); return a * 60 + (b || 0); };
  const ci = mm(cand.ini), cf = cand.fim && cand.fim > cand.ini ? mm(cand.fim) : ci + 1;
  const gx = externosDoDia(cand.data).filter(e => !e.diaTodo && mm(e.hIni) < cf && ci < mm(e.hFim));
  if (!cs.length && !fx.length && !gx.length) return false;
  const box = f.querySelector('.conflito');
  box.innerHTML = `${ic('alert')}<div>${fx.length ? `<b>Agenda fechada</b>${fx.slice(0, 3).map(x => `<div>${fmtShort(x.o.data)} ${x.o.ini}: ${esc(x.motivo)}</div>`).join('')}${fx.length > 3 ? `<div>e mais ${fx.length - 3}…</div>` : ''}` : ''}${gx.length ? `<b${fx.length ? ' style="display:block;margin-top:6px"' : ''}>Conflito com o Google Agenda</b>${gx.slice(0, 3).map(e => `<div>${esc(e.titulo)} · ${e.hIni}–${e.hFim}</div>`).join('')}` : ''}${cs.length ? `<b${fx.length || gx.length ? ' style="display:block;margin-top:6px"' : ''}>Conflito de horário</b>${cs.slice(0, 3).map(o => `<div>${esc(evTitulo(o.ev, false))} · ${fmtShort(o.data)} ${o.ini}${o.fim ? '–' + o.fim : ''}</div>`).join('')}${cs.length > 3 ? `<div>e mais ${cs.length - 3}…</div>` : ''}` : ''}</div>`;
  box.hidden = false;
  f.dataset.ok = '1';
  f.querySelector('[type=submit]').textContent = 'Salvar mesmo assim';
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  return true;
}
forms.evento = f => {
  const fd = new FormData(f), g = k => (fd.get(k) || '').toString().trim();
  const tipo = g('tipo');
  const sv = servicoDoForm(fd); if (sv === null) return;
  const ob = app.db.cfg.obrig || {};
  if (ob.servico && !sv) { f.servico.focus(); return aviso('Escolha o serviço'); }
  if (ob.termino && !g('fim')) { f.fim.focus(); return aviso('Informe o horário de término'); }
  if (ob.local && !g('local')) { f.local.focus(); return aviso('Informe o local'); }
  let pacId = g('pac');
  const comPac = COM_PAC(tipo);
  if (comPac) {
    if (pacId === '__novo') {
      if (!g('pacNovo')) return aviso('Informe o nome do paciente');
      const dup = g('pacPront') && app.db.pacientes.find(p => p.pront && soDig(p.pront) === soDig(g('pacPront')));
      if (dup) return aviso('Esse prontuário já está cadastrado: ' + (app.db.cfg.discreto ? iniciais(dup.nome) : dup.nome));
    } else if (!pacId || !paciente(pacId)) return aviso(g('pacTxt') ? 'Toque no paciente na lista ou em “Cadastrar novo paciente”' : 'Informe o paciente');
  } else if (!g('titulo')) return aviso('Dê um título');
  const data = g('data'), ini = g('ini'); if (!data || !ini) return aviso('Informe data e horário');
  let fim = g('fim'); if (fim && fim <= ini) fim = '';
  const rep = g('rep') || 'nao';
  let ate = rep !== 'nao' ? g('ate') : ''; if (ate && ate < data) ate = '';
  const id = f.dataset.id, atual = id ? app.db.eventos.find(e => e.id === id) : null;
  if (checarConflito(f, { tipo, data, ini, fim, rep, ate, occ: atual ? atual.occ : {} }, id)) return;
  if (comPac && pacId === '__novo') {
    const p = tocar({ id: uid(), nome: g('pacNovo'), pront: g('pacPront'), tel: g('pacTel'), servico: sv, obs: '', ativo: true }); app.db.pacientes.push(p); pacId = p.id;
  }
  const dados = { tipo, titulo: comPac ? g('tituloAt') : g('titulo'), pac: comPac ? pacId : '', servico: sv, data, ini, fim, rep, ate, lembrete: Number(g('lembrete')), repLemb: Number(g('repLemb')) || 0, local: g('local'), notas: g('notas') };
  if (atual) {
    if (atual.rep === 'nao' && rep === 'nao' && atual.data !== data && atual.occ[atual.data]) { atual.occ[data] = atual.occ[atual.data]; delete atual.occ[atual.data]; }
    Object.assign(atual, dados); tocar(atual);
  } else app.db.eventos.push(tocar(Object.assign({ id: uid(), occ: {} }, dados)));
  salvar(); fecharFolha(); st().dia = data; if (st().tab !== 'inicio') st().tab = 'agenda'; app.render(); aviso('Salvo');
  if (dados.lembrete >= 0) pedirPermissao(true);
  if (!atual && !COM_PAC(tipo) && app.db.cfg.ofertarEnvio !== false) {
    const novo = app.db.eventos[app.db.eventos.length - 1], o = ocorrencia(novo.id, novo.data);
    if (o) setTimeout(() => oferecerEnvio(novo, o, true), 350);
  }
};
acoes.formEventoPre = base => formEvento(base);

// ---------- resumo para enviar ----------
const linhaHora = o => o.ini + (o.fim ? ' às ' + o.fim : '');
/** Resumo de um compromisso/atividade (sem dados de paciente). */
export function textoResumo(ev, o) {
  const s = servico(ev.servico);
  return [`*${ev.titulo || TIPO[ev.tipo]}*`, `📅 ${fmtLong(o.data)} · ${linhaHora(o)}`, ev.local ? `📍 ${ev.local}` : '',
    ev.rep !== 'nao' ? `🔁 ${REP[ev.rep]}` : '', s ? `🏷 ${s.nome}` : ''].filter(Boolean).join('\n');
}
/** Mensagem de lembrete para o próprio paciente do atendimento. */
function textoPaciente(ev, o, p) {
  const nome = p ? p.nome.trim().split(/\s+/)[0] : '';
  return `Olá${nome ? ', ' + nome : ''}! Lembrete do seu atendimento: ${fmtLong(o.data)}, às ${o.ini}${ev.local ? ', em ' + ev.local : ''}. Caso não possa comparecer, por favor avise.`;
}
export function oferecerEnvio(ev, o, depoisDeSalvar) {
  if (COM_PAC(ev.tipo)) {
    const p = paciente(ev.pac);
    abrirEnvio('Mensagem ao paciente', textoPaciente(ev, o, p), p && p.tel, p && p.tel ? '' : 'O paciente não tem telefone cadastrado: o WhatsApp vai pedir o contato.');
  } else abrirEnvio(depoisDeSalvar ? 'Salvo! Enviar resumo?' : 'Enviar resumo', textoResumo(ev, o), '', depoisDeSalvar ? 'Mande para quem vai participar. Para não ver mais esta pergunta, desligue em Mais › Agenda.' : '');
}
acoes.evEnviar = el => { const o = ocorrencia(el.dataset.id, el.dataset.orig); if (o) oferecerEnvio(o.ev, o); };
acoes.enviarDia = el => {
  const d = el.dataset.day, ocs = ocorrenciasDoDia(d).filter(o => !o.skip && o.status !== 'desmarcou' && o.status !== 'naofeito');
  const ts = app.db.tarefas.filter(t => aberta(t) && t.prazo === d);
  const l = [`*Agenda de ${fmtLong(d)}*`];
  for (const o of ocs) l.push(`• ${o.ini}${o.fim ? '–' + o.fim : ''} ${COM_PAC(o.ev.tipo) ? 'Atendimento' : (o.ev.titulo || TIPO[o.ev.tipo])}${!COM_PAC(o.ev.tipo) && o.ev.local ? ' (' + o.ev.local + ')' : ''}`);
  if (ts.length) { l.push('', '*Tarefas*'); for (const t of ts) l.push(`• ${t.titulo}${t.hora ? ' até ' + t.hora : ''}`); }
  if (!ocs.length && !ts.length) l.push('Nada marcado.');
  abrirEnvio('Enviar agenda do dia', l.join('\n'), '', 'Atendimentos aparecem só como “Atendimento”, sem nome do paciente.');
};
acoes.evNovo = el => formEvento({ tipo: el.dataset.tipo || 'compromisso', data: el.dataset.day || (st().dia >= today() ? st().dia : today()) });
acoes.evEditar = el => { const ev = app.db.eventos.find(e => e.id === el.dataset.id); if (ev) formEvento(clone(ev)); };

// ---------- detalhe ----------
export function detalheOcorrencia(evId, orig) {
  const o = ocorrencia(evId, orig); if (!o) return;
  const ev = o.ev, s = servico(ev.servico), p = COM_PAC(ev.tipo) ? paciente(ev.pac) : null;
  const conf = conflitosDe({ data: o.data, ini: o.ini, fim: o.fim, rep: 'nao' }, ev.id);
  abrirFolha(cabecalho(esc(TIPO[ev.tipo])) + `
  <div class="card det" style="--c:${s ? s.cor : 'var(--line)'}">
  ${p ? `<button class="det-t det-link" data-act="paciente" data-id="${p.id}">${esc(evTitulo(ev))}<span>Ver paciente ›</span></button>` : `<div class="det-t">${esc(evTitulo(ev))}</div>`}
  <div class="dl">
  <div>${ic('cal')}<span class="cap">${fmtLong(o.data)}</span></div>
  <div>${ic('clock')}<span>${o.ini}${o.fim ? ' – ' + o.fim : ''}</span></div>
  ${ev.retornoDe ? `<div>${ic('hist')}<span>Retorno do dia ${fmtShort(ev.retornoDe.split('@')[1])}</span></div>` : ''}
  ${o.movida ? `<div>${ic('move')}<span>Remarcado · original: ${fmtShort(o.orig)} às ${ev.ini}</span></div>` : ''}
  ${ev.rep !== 'nao' ? `<div>${ic('rep')}<span>${REP[ev.rep]}${ev.ate ? ' até ' + fmtShort(ev.ate) : ''}</span></div>` : ''}
  ${s ? `<div>${ic('tag')}<span>${esc(s.nome)}</span></div>` : ''}
  ${p && p.pront ? `<div>${ic('note')}<span>Prontuário ${esc(p.pront)}</span></div>` : ''}
  ${ev.local ? `<div>${ic('pin')}<span>${esc(ev.local)}</span></div>` : ''}
  <div>${ic('bell')}<span>${LEMB[String(ev.lembrete)] || 'Sem lembrete'}${ev.lembrete >= 0 && ev.repLemb ? ' · repete ' + REP_LEMB[String(ev.repLemb)].toLowerCase() : ''}</span></div>
  ${ev.notas ? `<div>${ic('note')}<span class="pre">${esc(ev.notas)}</span></div>` : ''}
  </div></div>
  ${conf.length ? `<div class="banner">${ic('alert')}<span>Conflita com <b>${esc(evTitulo(conf[0].ev, false))}</b> (${conf[0].ini}${conf[0].fim ? '–' + conf[0].fim : ''})${conf.length > 1 ? ` e mais ${conf.length - 1}` : ''}.</span></div>` : ''}
  ${COM_PAC(ev.tipo) ? `<h2>Presença nesta sessão</h2><div class="stset">${Object.entries(STL).map(([k, v]) => `<button class="${k} ${o.status === k ? 'on' : ''}" data-act="evStatus" data-id="${ev.id}" data-orig="${o.orig}" data-st="${k}">${v}</button>`).join('')}</div>
  ${campoEvolucao(ev, o)}`
  : `<h2>Situação</h2><div class="stset s2">${Object.entries(STL_GERAL).map(([k, v]) => `<button class="${k} ${o.status === k ? 'on' : ''}" data-act="evStatus" data-id="${ev.id}" data-orig="${o.orig}" data-st="${k}">${v}</button>`).join('')}</div>
  <p class="note">Ao marcar, os alertas deste ${ev.tipo === 'atividade' ? 'item' : 'compromisso'} param. Toque de novo para desmarcar.</p>`}
  <div class="btns h"><button class="btn" data-act="evRemarcar" data-id="${ev.id}" data-orig="${o.orig}">${ic('move')}Remarcar</button><button class="btn" data-act="evRetorno" data-id="${ev.id}" data-orig="${o.orig}">${ic('plus')}Retorno</button></div>
  ${o.movida ? `<div class="btns"><button class="btn" data-act="evDesmover" data-id="${ev.id}" data-orig="${o.orig}">Desfazer remarcação</button></div>` : ''}
  <div class="acoes-ic">
   <button data-act="evEnviar" data-id="${ev.id}" data-orig="${o.orig}">${ic('send')}<span>${COM_PAC(ev.tipo) ? 'Mensagem' : 'Enviar'}</span></button>
   <button data-act="evEditar" data-id="${ev.id}">${ic('edit')}<span>Editar</span></button>
   <a href="${linkGoogle(o)}" target="_blank" rel="noopener">${ic('ext')}<span>Google</span></a>
   <button class="dan" data-act="evExcluir" data-id="${ev.id}" data-orig="${o.orig}">${ic('trash')}<span>Excluir</span></button>
  </div>`);
}
acoes.ocorrencia = el => detalheOcorrencia(el.dataset.id, el.dataset.orig);

// ---------- evolução da sessão (salva sozinha enquanto digita) ----------
const quandoSalvo = ms => 'Salvo às ' + new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
function campoEvolucao(ev, o) {
  const e = evolucaoDaSessao(ev.id, o.orig);
  return `<h2>Evolução desta sessão</h2><textarea class="in evo-txt" rows="5" maxlength="20000" data-evo="${ev.id}" data-orig="${o.orig}" data-data="${o.data}" data-hora="${o.ini}" placeholder="Registre a evolução da sessão…">${e ? esc(e.texto) : ''}</textarea>
  <div class="hint evo-st">${e ? quandoSalvo(e.atualizadoEm) + ' · fica no histórico do paciente' : 'Salva sozinha enquanto você escreve e fica no histórico do paciente.'}</div>`;
}
let evoTimer = null;
aoDigitar.push(el => {
  if (!el.dataset || !el.dataset.evo) return;
  clearTimeout(evoTimer);
  const st = el.parentNode.querySelector('.evo-st'); if (st) st.textContent = 'Salvando…';
  evoTimer = setTimeout(() => {
    const ev = app.db.eventos.find(x => x.id === el.dataset.evo); if (!ev) return;
    const e = gravarEvolucao({ pac: ev.pac, ev: ev.id, orig: el.dataset.orig, data: el.dataset.data, hora: el.dataset.hora, texto: el.value });
    salvar();
    if (st) st.textContent = e ? quandoSalvo(e.atualizadoEm) + ' · fica no histórico do paciente' : 'Evolução vazia (não salva).';
  }, 700);
});
acoes.abrirOcorrencia = (id, orig) => detalheOcorrencia(id, orig);

function linkGoogle(o) {
  const ev = o.ev, rec = ev.rep !== 'nao' && !o.movida;
  const d = (rec ? ev.data : o.data).replace(/-/g, ''), ini = rec ? ev.ini : o.ini, fim = (rec ? ev.fim : o.fim) || addMin(ini, 60);
  let u = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(evTitulo(ev, true)) + '&dates=' + d + 'T' + ini.replace(':', '') + '00/' + d + 'T' + fim.replace(':', '') + '00&ctz=' + encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo');
  if (ev.local) u += '&location=' + encodeURIComponent(ev.local);
  if (ev.notas && !COM_PAC(ev.tipo)) u += '&details=' + encodeURIComponent(ev.notas);
  const rr = { dia: 'FREQ=DAILY', util: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', sem: 'FREQ=WEEKLY', quinz: 'FREQ=WEEKLY;INTERVAL=2', mes: 'FREQ=MONTHLY' }[ev.rep];
  if (rr && rec) u += '&recur=' + encodeURIComponent('RRULE:' + rr + (ev.ate ? ';UNTIL=' + ev.ate.replace(/-/g, '') + 'T235959Z' : ''));
  return u;
}

acoes.evStatus = el => {
  const ev = app.db.eventos.find(x => x.id === el.dataset.id); if (!ev) return;
  const k = el.dataset.orig, cur = ev.occ[k] || {}, s = el.dataset.st;
  ev.occ[k] = Object.assign({}, cur, { status: cur.status === s ? undefined : s });
  if (!ev.occ[k].status) delete ev.occ[k].status;
  if (!Object.keys(ev.occ[k]).length) delete ev.occ[k];
  tocar(ev); salvar(); app.render(); detalheOcorrencia(ev.id, k);
};

// ---------- remarcar ----------
acoes.evRetorno = el => acoes.evRemarcar(el, true);
acoes.evRemarcar = (el, retorno) => {
  const o = ocorrencia(el.dataset.id, el.dataset.orig); if (!o) return;
  const rep = o.ev.rep !== 'nao';
  // já aconteceu (tem situação marcada ou o dia passou): o padrão é manter este registro e marcar o retorno
  const manter = retorno === true || !!o.status || o.data < today();
  const sug = manter && o.data <= today() ? addDays(o.data, 7) : o.data;
  abrirFolha(cabecalho(retorno === true ? 'Marcar retorno' : 'Remarcar') + `<form data-form="remarcar" data-id="${o.ev.id}" data-orig="${o.orig}">
  <p class="note top">${esc(evTitulo(o.ev))} · ${fmtShort(o.data)}, ${o.ini}${o.fim ? '–' + o.fim : ''}${o.status ? ' · ' + esc(rotuloStatus(o.status)).toLowerCase() : ''}</p>
  <div class="f seg"><label><input type="radio" name="modo" value="retorno" ${manter ? 'checked' : ''}><span>Manter este e marcar retorno</span></label><label><input type="radio" name="modo" value="mover" ${manter ? '' : 'checked'}><span>Mover para outra data</span></label></div>
  <div class="hint modo-hint">${manter ? 'Este registro continua no dia em que está; o retorno entra como um novo item na nova data.' : 'Este item sai do dia atual e vai para a nova data.'}</div>
  <div class="f"><label class="l">Nova data</label><input class="in" type="date" name="data" value="${sug}" required></div>
  <div class="f g2"><div><label class="l">Início</label><input class="in" type="time" name="ini" value="${o.ini}" required></div><div><label class="l">Término</label><input class="in" type="time" name="fim" value="${o.fim}"></div></div>
  <div class="chips nowrap">${[['Amanhã', 1], ['+2 dias', 2], ['+1 semana', 7]].map(([t, n]) => `<button type="button" class="chip" data-act="remarcarAtalho" data-n="${n}">${t}</button>`).join('')}</div>
  ${rep ? '<p class="hint">Ao mover, só esta ocorrência muda. Para mudar a série toda, use <b>Editar</b>.</p>' : ''}
  <div class="conflito" hidden></div>
  <div class="btns"><button class="btn pri" type="submit">${manter ? 'Marcar retorno' : 'Remarcar'}</button></div></form>`);
};
aoMudar.push(el => {
  const f = el.form; if (!f || f.dataset.form !== 'remarcar' || el.name !== 'modo') return;
  const ret = el.value === 'retorno';
  f.querySelector('.modo-hint').textContent = ret ? 'Este registro continua no dia em que está; o retorno entra como um novo item na nova data.' : 'Este item sai do dia atual e vai para a nova data.';
  f.querySelector('[type=submit]').textContent = ret ? 'Marcar retorno' : 'Remarcar';
});
acoes.remarcarAtalho = el => { const f = el.closest('form'); const o = ocorrencia(f.dataset.id, f.dataset.orig); f.data.value = addDays(o.data, +el.dataset.n); f.data.dispatchEvent(new Event('change', { bubbles: true })); };
aoMudar.push(el => { const f = el.form; if (f && f.dataset.form === 'remarcar' && f.dataset.ok) { delete f.dataset.ok; f.querySelector('.conflito').hidden = true; f.querySelector('[type=submit]').textContent = f.modo.value === 'retorno' ? 'Marcar retorno' : 'Remarcar'; } });
forms.remarcar = f => {
  const ev = app.db.eventos.find(x => x.id === f.dataset.id); if (!ev) return;
  const orig = f.dataset.orig, data = f.data.value, ini = f.ini.value; let fim = f.fim.value;
  if (!data || !ini) return aviso('Informe data e horário');
  if (fim && fim <= ini) fim = '';
  if (checarConflito(f, { tipo: ev.tipo, data, ini, fim, rep: 'nao' }, f.modo.value === 'retorno' ? null : ev.id)) return;
  marcarDesfazer();
  if (f.modo.value === 'retorno') {
    // novo item na nova data, com os mesmos dados (paciente, serviço, local, lembretes); o original fica como está
    const novo = tocar({ id: uid(), occ: {}, tipo: ev.tipo, titulo: ev.titulo, pac: ev.pac, servico: ev.servico, data, ini, fim, rep: 'nao', ate: '',
      lembrete: ev.lembrete, repLemb: ev.repLemb || 0, local: ev.local, notas: '', retornoDe: ev.id + '@' + orig });
    app.db.eventos.push(novo);
    salvar(); fecharFolha(); st().dia = data; app.render(); aviso('Retorno marcado para ' + fmtRel(data).toLowerCase() + ' às ' + ini, true);
    return;
  }
  if (ev.rep === 'nao') {
    if (ev.occ[ev.data] && data !== ev.data) { ev.occ[data] = ev.occ[ev.data]; delete ev.occ[ev.data]; }
    Object.assign(ev, { data, ini, fim });
  } else {
    const cur = ev.occ[orig] || {};
    if (data === orig && ini === ev.ini && fim === (ev.fim || '')) delete cur.mov; else cur.mov = { data, ini, fim };
    if (Object.keys(cur).length) ev.occ[orig] = cur; else delete ev.occ[orig];
  }
  tocar(ev); salvar(); fecharFolha(); st().dia = data; app.render(); aviso('Remarcado para ' + fmtRel(data).toLowerCase() + ' às ' + ini, true);
};
acoes.evDesmover = el => {
  const ev = app.db.eventos.find(x => x.id === el.dataset.id); if (!ev) return;
  const k = el.dataset.orig; if (ev.occ[k]) { delete ev.occ[k].mov; if (!Object.keys(ev.occ[k]).length) delete ev.occ[k]; }
  tocar(ev); salvar(); app.render(); detalheOcorrencia(ev.id, k); aviso('Voltou ao horário original');
};

// ---------- excluir ----------
acoes.evExcluir = el => {
  const ev = app.db.eventos.find(e => e.id === el.dataset.id); if (!ev) return;
  const day = el.dataset.orig;
  if (ev.rep === 'nao') { marcarDesfazer(); app.db.eventos = app.db.eventos.filter(e => e !== ev); registrarExclusao('evento', ev.id); salvar(); fecharFolha(); app.render(); return aviso('Excluído', true); }
  abrirFolha(cabecalho('Excluir item que se repete') + `<div class="sec">
  <button class="item" data-act="evExcluir1" data-id="${ev.id}" data-orig="${day}"><div class="grow"><div class="t">Só esta ocorrência</div><div class="meta cap">${fmtLong(day)}</div></div></button>
  <button class="item" data-act="evExcluirFut" data-id="${ev.id}" data-orig="${day}"><div class="grow"><div class="t">Desta em diante</div><div class="meta">Mantém o histórico anterior</div></div></button>
  <button class="item dan" data-act="evExcluirTudo" data-id="${ev.id}"><div class="grow"><div class="t">Toda a série</div><div class="meta">Inclui o histórico de presença</div></div></button></div>`);
};
acoes.evExcluir1 = el => { const ev = app.db.eventos.find(x => x.id === el.dataset.id); marcarDesfazer(); ev.occ[el.dataset.orig] = { skip: true }; tocar(ev); salvar(); fecharFolha(); app.render(); aviso('Removido desta data', true); };
acoes.evExcluirFut = el => {
  const ev = app.db.eventos.find(x => x.id === el.dataset.id), day = el.dataset.orig; marcarDesfazer();
  if (day <= ev.data) { app.db.eventos = app.db.eventos.filter(x => x !== ev); registrarExclusao('evento', ev.id); }
  else { ev.ate = addDays(day, -1); for (const k in ev.occ) if (k >= day) delete ev.occ[k]; tocar(ev); }
  salvar(); fecharFolha(); app.render(); aviso('Série encerrada', true);
};
acoes.evExcluirTudo = el => { marcarDesfazer(); app.db.eventos = app.db.eventos.filter(x => x.id !== el.dataset.id); registrarExclusao('evento', el.dataset.id); salvar(); fecharFolha(); app.render(); aviso('Série excluída', true); };
export { fmtDM };
