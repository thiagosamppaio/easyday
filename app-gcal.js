// Google Agenda (só no APK): copia a agenda do EasyDay para uma agenda "EasyDay" do Google
// e mostra, dentro do EasyDay, os eventos das agendas do Google que você escolher.
// Atendimentos vão só com as iniciais (ou só o horário); evoluções, prontuário e anotações nunca saem do app.
import { app } from './app-dados.js';
import { today, addDays, parse, iniciais } from './app-util.js';
import { ocorrenciasDe, evTitulo, periodos, aberta } from './app-regras.js';
import { naoAconteceu } from './app-util.js';

export const gcalDisponivel = () => !!(app.nativo && typeof app.nativo.gcalAgendas === 'function');
export const cfgG = () => { const c = app.db.cfg; if (!c.gcal) c.gcal = { enviar: false, cal: '', nomeCal: '', importar: [], atend: 'iniciais', tarefas: true }; return c.gcal; };
export const gcalPermitido = () => { try { return gcalDisponivel() && app.nativo.gcalPermissao(); } catch (e) { return false; } };
export function gcalAgendas() { try { return JSON.parse(app.nativo.gcalAgendas()) || []; } catch (e) { return []; } }

let aoPermitir = null;
window.__gcalPerm = ok => { const f = aoPermitir; aoPermitir = null; if (f) f(ok); };
export const pedirPermissaoAgenda = () => new Promise(ok => { aoPermitir = ok; try { app.nativo.gcalPedirPermissao(); } catch (e) { ok(false); } });

// ---------- leitura (Google → EasyDay) ----------
let cache = {}, cacheEm = 0;
export const limparCacheGoogle = () => { cache = {}; cacheEm = 0; };
function lerMes(mes) {
  const g = cfgG(), ids = (g.importar || []).filter(id => id && String(id) !== String(g.cal));
  if (!ids.length || !gcalPermitido()) return [];
  if (Date.now() - cacheEm > 5 * 60000) { cache = {}; cacheEm = Date.now(); }
  if (cache[mes]) return cache[mes];
  const ini = new Date(+mes.slice(0, 4), +mes.slice(5, 7) - 1, 1), fim = new Date(+mes.slice(0, 4), +mes.slice(5, 7), 1);
  let lista = [];
  try { lista = JSON.parse(app.nativo.gcalLer(ids.join(','), ini.getTime() - 86400000, fim.getTime() + 86400000)) || []; } catch (e) { lista = []; }
  return (cache[mes] = lista);
}
const p2 = n => String(n).padStart(2, '0');
const dataLocal = ms => { const d = new Date(ms); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const horaLocal = ms => { const d = new Date(ms); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
/** Eventos do Google Agenda no dia: [{id, titulo, ini, fim, diaTodo, local, cor, agenda}] */
export function externosDoDia(day) {
  if (!gcalDisponivel() || !(cfgG().importar || []).length) return [];
  const d0 = parse(day).getTime(), d1 = parse(addDays(day, 1)).getTime();
  return lerMes(day.slice(0, 7)).filter(e => {
    if (e.diaTodo) { const a = new Date(e.ini), z = new Date(e.fim); // dia todo vem em UTC
      const ia = `${a.getUTCFullYear()}-${p2(a.getUTCMonth() + 1)}-${p2(a.getUTCDate())}`, iz = `${z.getUTCFullYear()}-${p2(z.getUTCMonth() + 1)}-${p2(z.getUTCDate())}`;
      return ia <= day && day < iz; }
    return e.ini < d1 && e.fim > d0;
  }).map(e => Object.assign({}, e, { hIni: e.diaTodo ? '' : (e.ini < d0 ? '00:00' : horaLocal(e.ini)), hFim: e.diaTodo ? '' : (e.fim >= d1 ? '23:59' : horaLocal(e.fim)) }))
    .sort((a, b) => (a.diaTodo ? '' : a.hIni).localeCompare(b.diaTodo ? '' : b.hIni));
}

// ---------- envio (EasyDay → Google) ----------
const ms = (day, hora) => { const [y, m, d] = day.split('-').map(Number), [h, mi] = String(hora || '00:00').split(':').map(Number); return new Date(y, m - 1, d, h || 0, mi || 0).getTime(); };
const utc = day => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export function montarItens(de, ate) {
  const g = cfgG(), itens = [];
  for (const o of ocorrenciasDe(app.db.eventos, de, ate)) {
    if (naoAconteceu(o)) continue;
    const ev = o.ev, atend = ev.tipo === 'atendimento';
    if (atend && g.atend === 'nao') continue;
    const serv = (app.db.servicos.find(s => s.id === ev.servico) || {}).nome || '';
    let titulo;
    if (atend) { const p = app.db.pacientes.find(x => x.id === ev.pac); titulo = 'Atendimento' + (g.atend === 'iniciais' && p ? ' · ' + iniciais(p.nome) : '') + (serv ? ' (' + serv + ')' : ''); }
    else titulo = evTitulo(ev, true) + (serv && ev.tipo !== 'pessoal' ? ' (' + serv + ')' : '');
    const fim = o.fim && o.fim > o.ini ? o.fim : null;
    itens.push({ k: ev.id + '@' + o.orig, titulo, ini: ms(o.data, o.ini), fim: fim ? ms(o.data, fim) : ms(o.data, o.ini) + 30 * 60000, diaTodo: false, local: atend ? '' : (ev.local || ''), desc: o.status === 'realizado' ? 'Realizado' : '' });
  }
  for (const p of periodos()) {
    const a = p.de, z = p.ate || p.de; if (z < de || a > ate) continue;
    if (p.diaTodo) itens.push({ k: 'fech@' + p.id, titulo: 'Agenda fechada: ' + (p.motivo || 'sem atendimento'), ini: utc(a), fim: utc(addDays(z, 1)), diaTodo: true, local: '', desc: '' });
    else for (let d = a; d <= z; d = addDays(d, 1)) itens.push({ k: 'fech@' + p.id + '@' + d, titulo: 'Agenda fechada: ' + (p.motivo || 'sem atendimento'), ini: ms(d, p.ini), fim: ms(d, p.fim), diaTodo: false, local: '', desc: '' });
  }
  if (g.tarefas) for (const t of app.db.tarefas) {
    if (!aberta(t) || !t.prazo || t.prazo < de || t.prazo > ate) continue;
    itens.push({ k: 'tar@' + t.id, titulo: 'Tarefa: ' + (t.titulo || ''), ini: utc(t.prazo), fim: utc(addDays(t.prazo, 1)), diaTodo: true, local: '', desc: 'Prazo da tarefa' });
  }
  return itens;
}
let req = 0, pend = {}, timer = null, rodando = false;
window.__gcalResp = (r, ok, msg) => { const f = pend[r]; delete pend[r]; if (f) f(ok, msg); };
/** Envia já (devolve {ok, msg}). Janela: de ontem até 60 dias à frente. */
export function enviarGoogle() {
  const g = cfgG();
  if (!g.enviar || !g.cal || !gcalPermitido()) return Promise.resolve({ ok: false, msg: 'desligado' });
  if (rodando) return Promise.resolve({ ok: false, msg: 'ocupado' });
  rodando = true;
  const de = addDays(today(), -1), ate = addDays(today(), 60), itens = montarItens(de, ate);
  return new Promise(ok => {
    const r = ++req; pend[r] = (sucesso, msg) => {
      rodando = false;
      g.ultimo = sucesso ? new Date().toISOString() : g.ultimo; g.erro = sucesso ? '' : (msg || 'erro');
      g.resumo = sucesso ? msg : g.resumo;
      try { app.salvarSemSync(); } catch (e) { /* ignora */ } ok({ ok: sucesso, msg });
    };
    try { app.nativo.gcalExportar(r, String(g.cal), ms(de, '00:00'), ms(addDays(ate, 1), '00:00'), JSON.stringify(itens)); }
    catch (e) { delete pend[r]; rodando = false; ok({ ok: false, msg: e.message }); }
  });
}
/** Agenda um envio alguns segundos depois de cada alteração (junta várias alterações seguidas). */
export function agendarEnvioGoogle(atraso = 5000) {
  if (!cfgG().enviar) return;
  clearTimeout(timer); timer = setTimeout(() => enviarGoogle(), atraso);
}
export function apagarCopiasGoogle() { const g = cfgG(); if (!g.cal || !gcalPermitido()) return 0; try { return app.nativo.gcalLimpar(String(g.cal)); } catch (e) { return 0; } }
export function abrirNoGoogle(id) { try { app.nativo.gcalAbrir(String(id || '')); } catch (e) { /* ignora */ } }
