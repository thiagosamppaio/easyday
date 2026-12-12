// Utilitários gerais: datas, texto, ícones e constantes.
export const $ = s => document.querySelector(s);
export const $$ = s => [...document.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const pad = n => String(n).padStart(2, '0');
export const clone = o => JSON.parse(JSON.stringify(o));
/** Remove acentos e caixa, para comparações e busca. */
export const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// ---- datas (sempre 'AAAA-MM-DD' e 'HH:MM', no fuso do aparelho) ----
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const today = () => iso(new Date());
export const dayDiff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const at = (day, hm) => { const d = parse(day); const [h, m] = (hm || '00:00').split(':').map(Number); d.setHours(h, m, 0, 0); return d; };
export const minutos = hm => { const [h, m] = (hm || '00:00').split(':').map(Number); return h * 60 + m; };
export const hm = t => { t = Math.max(0, Math.min(t, 23 * 60 + 59)); return pad(Math.floor(t / 60)) + ':' + pad(t % 60); };
export const addMin = (h, n) => hm(minutos(h) + n);
export const inicioSemana = s => { const d = parse(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); };
export const inicioMes = s => s.slice(0, 8) + '01';
export const fimMes = s => { const d = parse(inicioMes(s)); d.setMonth(d.getMonth() + 1); d.setDate(0); return iso(d); };
export const addMeses = (s, n) => { const d = parse(inicioMes(s)); d.setMonth(d.getMonth() + n); return iso(d); };
/** Primeiro dia da semana na tela: domingo (padrão, como no Google Agenda) ou segunda. */
export const inicioSemanaTela = (s, domingo) => { if (!domingo) return inicioSemana(s); const d = parse(s); d.setDate(d.getDate() - d.getDay()); return iso(d); };
export const proximaSegunda = s => addDays(inicioSemana(s), 7);

export const DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const DOW_LONGO = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const MES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const fmtLong = s => parse(s).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
export const fmtShort = s => { const d = parse(s); return `${DOW[d.getDay()]}, ${d.getDate()} ${MES[d.getMonth()]}`; };
export const fmtDM = s => { const d = parse(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
/** "Hoje", "Amanhã", "Ontem" ou data curta. */
export const fmtRel = s => { const n = dayDiff(today(), s); return n === 0 ? 'Hoje' : n === 1 ? 'Amanhã' : n === -1 ? 'Ontem' : fmtShort(s); };
export const fmtHoras = min => { const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? (m ? `${h}h${pad(m)}` : `${h}h`) : `${m} min`; };

// ---- constantes de domínio ----
export const CORES = ['#2f6f68', '#3b6fb6', '#8a5cb8', '#c0563b', '#c58a1b', '#4e8a3e', '#b5487a', '#5b6770', '#0f8a9c', '#7a5c3e'];
export const REP = { nao: 'Não repete', dia: 'Todos os dias', util: 'Dias úteis (seg–sex)', sem: 'Toda semana', quinz: 'A cada 2 semanas', mes: 'Todo mês' };
export const LEMB = { '-1': 'Sem lembrete', '0': 'Na hora', '5': '5 min antes', '10': '10 min antes', '15': '15 min antes', '30': '30 min antes', '60': '1 hora antes', '120': '2 horas antes', '1440': '1 dia antes' };
/** Repetição do alerta até ser visto (minutos entre um toque e outro). */
export const REP_LEMB = { '0': 'Não repetir', '5': 'A cada 5 min', '10': 'A cada 10 min', '15': 'A cada 15 min', '30': 'A cada 30 min', '60': 'A cada 1 hora', '120': 'A cada 2 horas' };
export const MAX_REP_LEMB = 10; // toca no máximo 10 vezes além da primeira
export const campoRepLemb = v => `<div class="f"><label class="l">Repetir o alerta</label><select class="in" name="repLemb">${Object.entries(REP_LEMB).map(([k, t]) => `<option value="${k}" ${String(v || 0) === k ? 'selected' : ''}>${t}</option>`).join('')}</select><div class="hint">O alerta volta a tocar até você tocar em <b>Visto</b> (no máximo ${MAX_REP_LEMB} vezes).</div></div>`;
export const TIPO = { compromisso: 'Compromisso', atendimento: 'Atendimento', atividade: 'Atividade' };
/** Tipos de item ligados a um paciente. */
export const COM_PAC = t => t === 'atendimento';
export const STL = { realizado: 'Realizado', faltou: 'Faltou', desmarcou: 'Desmarcou' };
/** Situação de compromissos e atividades (não são atendimentos). */
export const STL_GERAL = { realizado: 'Realizado', naofeito: 'Não realizado' };
export const rotuloStatus = s => STL[s] || STL_GERAL[s] || s;
/** Ocorrência que não aconteceu (não conta horas nem conflitos). */
export const naoAconteceu = o => o.status === 'desmarcou' || o.status === 'naofeito';

// ---------- feriados nacionais (Brasil) ----------
function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${pad(mes)}-${pad(dia)}`;
}
const cacheFeriados = {};
/** Feriados nacionais e pontos facultativos nacionais do ano: { 'AAAA-MM-DD': { nome, facultativo } }. */
export function feriadosDoAno(ano) {
  if (cacheFeriados[ano]) return cacheFeriados[ano];
  const f = {}, fixo = (md, nome) => { f[`${ano}-${md}`] = { nome, facultativo: false }; }, p = pascoa(ano);
  fixo('01-01', 'Confraternização Universal'); fixo('04-21', 'Tiradentes'); fixo('05-01', 'Dia do Trabalho');
  fixo('09-07', 'Independência do Brasil'); fixo('10-12', 'Nossa Senhora Aparecida'); fixo('11-02', 'Finados');
  fixo('11-15', 'Proclamação da República');
  if (ano >= 2024) fixo('11-20', 'Dia Nacional de Zumbi e da Consciência Negra');
  fixo('12-25', 'Natal');
  f[addDays(p, -2)] = { nome: 'Sexta-feira Santa', facultativo: false };
  f[addDays(p, -48)] = { nome: 'Carnaval', facultativo: true };
  f[addDays(p, -47)] = { nome: 'Carnaval', facultativo: true };
  f[addDays(p, -46)] = { nome: 'Quarta-feira de Cinzas (até as 14h)', facultativo: true };
  f[addDays(p, 60)] = { nome: 'Corpus Christi', facultativo: true };
  return (cacheFeriados[ano] = f);
}
/** Feriado do dia (ou null). Respeita a opção de mostrar feriados. */
export const feriado = (dia, ativo = true) => ativo ? feriadosDoAno(+dia.slice(0, 4))[dia] || null : null;
export const textoFeriado = f => f.facultativo ? 'Ponto facultativo: ' + f.nome : 'Feriado nacional: ' + f.nome;
/** Dias desde o último backup (null se nunca fez). */
export const diasSemBackup = cfg => cfg.backup && cfg.backup.ultimo ? Math.floor((Date.now() - cfg.backup.ultimo) / 864e5) : null;
export const emailValido = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || '').trim());
/** Rótulo de campo com asterisco quando obrigatório. */
export const rotuloCampo = (t, obrig) => obrig ? `${t} <span class="obr" title="Obrigatório">*</span>` : t;
export const TEMAS = {
  classico: { nome: 'Verde', cores: ['#f4f1eb', '#2f6f68', '#e4eeeb', '#1c2320'] },
  oceano: { nome: 'Azul oceano', cores: ['#eef2f7', '#2c5c9a', '#e2eaf5', '#17202b'] },
  terracota: { nome: 'Terracota', cores: ['#f8f1ea', '#b0532d', '#f4e2d5', '#2a1e18'] },
};
export const PRIO = { alta: 'Alta', media: 'Normal', baixa: 'Baixa' };
export const PRIO_ORDEM = { alta: 0, media: 1, baixa: 2 };
export const STATUS = { pendente: 'Pendente', andamento: 'Em andamento', concluida: 'Concluída', cancelada: 'Cancelada' };
export const ESFERA = { profissional: 'Profissional', pessoal: 'Pessoal' };
export const MODELOS_SERVICO = [
  { nome: 'Coordenação de Saúde Mental', esfera: 'profissional' },
  { nome: 'Serviços da RAPS', esfera: 'profissional' },
  { nome: 'Docência', esfera: 'profissional' },
  { nome: 'Atividades clínicas', esfera: 'profissional' },
  { nome: 'Projetos institucionais', esfera: 'profissional' },
  { nome: 'Pessoal', esfera: 'pessoal' },
];

// ---- ícones (traço, 24×24) ----
const IC = {
  home: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  tasks: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  more: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  l: '<path d="M15 18l-6-6 6-6"/>', r: '<path d="M9 18l6-6-6-6"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
  rep: '<path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  pin: '<path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
  note: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8"/>',
  tag: '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  ext: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/>',
  alert: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
  layers: '<path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5M2 12l10 5 10-5"/>',
  zap: '<path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/>',
  move: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  filter: '<path d="M22 3H2l8 9.46V19l4 2v-8.54z"/>',
  hist: '<path d="M3 3v5h5"/><path d="M3.05 13A9 9 0 1 0 6 5.3L3 8"/><path d="M12 7v5l4 2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/>',
  send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7z"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
};
export const ic = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${IC[n] || ''}</svg>`;
export const iniciais = n => String(n || '').trim().split(/\s+/).filter((w, i, a) => i === 0 || i === a.length - 1 || w.length > 3).map(w => w[0].toUpperCase() + '.').join(' ') || '?';
export const plural = (n, s, p) => `${n} ${n === 1 ? s : (p || s + 's')}`;
