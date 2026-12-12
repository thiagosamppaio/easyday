// Sincronização entre aparelhos (celular ↔ computador) pelo Google Drive do próprio usuário.
// Os dados vão CRIPTOGRAFADOS com uma senha que só o usuário sabe (AES-GCM, chave derivada por PBKDF2).
// Cada item tem "atualizadoEm"; na mescla vence a versão mais recente de cada item e as exclusões são respeitadas.
import { app } from './app-dados.js';

const COLS = { eventos: 'evento', tarefas: 'tarefa', pacientes: 'paciente', servicos: 'servico', evolucoes: 'evolucao', bloqueios: 'bloqueio', projetos: 'projeto', notas: 'nota' };
const K_CHAVE = 'easyday.sync.chave', K_SNAP = 'easyday.sync.snap', K_INFO = 'easyday.sync.info';
const ITER = 210000;

// ---------- utilidades ----------
const ler = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const gravar = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignora */ } };
function paraB64(buf) {
  const b = new Uint8Array(buf); let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
/** Impressão digital curta de um texto (para saber o que mudou desde a última sincronização). */
function hash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36) + s.length.toString(36); }

// ---------- criptografia ----------
export const criptoDisponivel = () => !!(window.crypto && crypto.subtle);
export async function derivarChave(senha, saltB64, iter = ITER) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: deB64(saltB64), iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}
export const novoSalt = () => paraB64(crypto.getRandomValues(new Uint8Array(16)));
export async function cifrar(obj, chave, salt, iter = ITER) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const dados = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chave, new TextEncoder().encode(JSON.stringify(obj)));
  return { formato: 'easyday-cripto', v: 1, salt, iter, iv: paraB64(iv), dados: paraB64(dados) };
}
/** Abre um envelope criptografado. Lança erro se a senha/chave não for a certa. */
export async function decifrar(env, chave) {
  const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(env.iv) }, chave, deB64(env.dados));
  return JSON.parse(new TextDecoder().decode(claro));
}
export const ehEnvelope = d => !!(d && d.formato === 'easyday-cripto' && d.dados && d.iv && d.salt);

// chave guardada neste aparelho (para não pedir a senha toda hora)
let chaveMem = null;
async function chaveGuardada() {
  if (chaveMem) return chaveMem;
  const g = ler(K_CHAVE); if (!g || !criptoDisponivel()) return null;
  try { chaveMem = { salt: g.salt, iter: g.iter || ITER, k: await crypto.subtle.importKey('raw', deB64(g.k), { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']) }; } catch (e) { chaveMem = null; }
  return chaveMem;
}
async function guardarChave(k, salt, iter) {
  gravar(K_CHAVE, { salt, iter, k: paraB64(await crypto.subtle.exportKey('raw', k)) });
  chaveMem = { salt, iter, k };
}
export const temSenha = () => !!ler(K_CHAVE);

/** Conteúdo de backup: criptografado quando a senha de sincronização está definida neste aparelho. */
export async function conteudoBackup() {
  const c = await chaveGuardada();
  if (!c) return JSON.stringify(app.db);
  return JSON.stringify(await cifrar(app.db, c.k, c.salt, c.iter));
}
/** Abre um backup criptografado: tenta a chave deste aparelho; se não servir, pede a senha. */
export async function abrirBackupCifrado(env) {
  const c = await chaveGuardada();
  if (c && c.salt === env.salt) { try { return await decifrar(env, c.k); } catch (e) { /* pede a senha */ } }
  const senha = prompt('Este backup está protegido. Digite a senha de sincronização usada para criá-lo:');
  if (!senha) return null;
  try { return await decifrar(env, await derivarChave(senha, env.salt, env.iter || ITER)); }
  catch (e) { alert('Senha incorreta.'); return null; }
}

// ---------- transporte (como o arquivo vai e vem do Drive) ----------
// No APK: pela ponte nativa. No navegador do computador: definido pelo EasyDay Web.
let transporte = null;
export function definirTransporte(t) { transporte = t; }
const pendentesNativo = new Map(); let seqNativo = 0;
window.__syncResp = (req, ok, msg, conteudo) => {
  const p = pendentesNativo.get(req); if (!p) return; pendentesNativo.delete(req);
  if (ok) p.ok(conteudo || null); else p.erro(new Error(msg || 'falha'));
};
function chamarNativo(metodo, ...args) {
  return new Promise((ok, erro) => {
    const req = ++seqNativo; pendentesNativo.set(req, { ok, erro });
    try { app.nativo[metodo](req, ...args); } catch (e) { pendentesNativo.delete(req); erro(e); }
    setTimeout(() => { if (pendentesNativo.has(req)) { pendentesNativo.delete(req); erro(new Error('O Drive não respondeu')); } }, 60000);
  });
}
export function transporteNativoDisponivel() { return !!(app.nativo && typeof app.nativo.syncBaixar === 'function'); }
function transporteAtual() {
  if (transporte) return transporte;
  if (transporteNativoDisponivel()) {
    return {
      pronto: () => { try { return app.nativo.driveConectado(); } catch (e) { return false; } },
      baixar: () => chamarNativo('syncBaixar'),
      enviar: txt => chamarNativo('syncEnviar', txt),
    };
  }
  return null;
}

// ---------- estado visível na tela ----------
export const estadoSync = Object.assign({ fase: 'desligada', msg: '', ultimo: 0 }, ler(K_INFO) || {});
function definirEstado(fase, msg = '') {
  estadoSync.fase = fase; estadoSync.msg = msg;
  if (fase === 'ok') estadoSync.ultimo = Date.now();
  gravar(K_INFO, { ultimo: estadoSync.ultimo });
  try { app.aoMudarSync && app.aoMudarSync(estadoSync); } catch (e) { /* ignora */ }
}
export const syncAtiva = () => temSenha() && !!transporteAtual();

// ---------- mescla ----------
/** Carimba com a hora atual os itens alterados aqui desde a última sincronização. Devolve quantos. */
function marcarAlteracoesLocais() {
  const snap = ler(K_SNAP) || {}, agora = Date.now(); let n = 0;
  for (const col of Object.keys(COLS)) for (const it of app.db[col] || []) {
    const h = hash(JSON.stringify(it));
    if (snap[col + ':' + it.id] !== h && (it.atualizadoEm || 0) < agora) { it.atualizadoEm = agora; n++; }
  }
  return n;
}
function guardarSnapshot(db) {
  const snap = {};
  for (const col of Object.keys(COLS)) for (const it of db[col] || []) snap[col + ':' + it.id] = hash(JSON.stringify(it));
  gravar(K_SNAP, snap);
}
const pacote = db => { const p = { formato: 'easyday-sync-dados', v: 1, exclusoes: db.exclusoes || [] }; for (const col of Object.keys(COLS)) p[col] = db[col] || []; return p; };
/** Junta duas versões: por item vence a mais recente; exclusões removem itens mais antigos que elas. */
export function mesclar(a, b) {
  const r = {};
  const exc = new Map();
  for (const x of [...(a.exclusoes || []), ...(b.exclusoes || [])]) { const k = x.tipo + ':' + x.id, ja = exc.get(k); if (!ja || x.em > ja.em) exc.set(k, x); }
  for (const [col, tipo] of Object.entries(COLS)) {
    const m = new Map();
    for (const it of [...(a[col] || []), ...(b[col] || [])]) { const ja = m.get(it.id); if (!ja || (it.atualizadoEm || 0) > (ja.atualizadoEm || 0)) m.set(it.id, it); }
    r[col] = [...m.values()].filter(it => { const x = exc.get(tipo + ':' + it.id); return !x || (it.atualizadoEm || 0) > x.em; });
  }
  r.exclusoes = [...exc.values()].sort((x, y) => x.em - y.em).slice(-2000);
  return r;
}

// ---------- sincronizar ----------
let rodando = null, deNovo = false, timer = null;
export let aplicandoSync = false;
/** Sincroniza agora (uma por vez; se pedirem durante, roda de novo no fim). */
export function sincronizar() {
  if (!syncAtiva()) return Promise.resolve(false);
  if (rodando) { deNovo = true; return rodando; }
  rodando = (async () => {
    const t = transporteAtual(), c = await chaveGuardada();
    if (!c) { definirEstado('senha', 'Digite a senha de sincronização neste aparelho.'); return false; }
    if (t.pronto && !t.pronto()) { definirEstado('reconectar', 'Conecte o Google Drive.'); return false; }
    definirEstado('sincronizando');
    try {
      if (marcarAlteracoesLocais()) { aplicandoSync = true; try { await app.salvarSemSync(); } finally { aplicandoSync = false; } }
      const txt = await t.baixar();
      let remoto = null;
      if (txt) {
        const env = JSON.parse(txt);
        if (env.salt !== c.salt) { definirEstado('senha', 'A senha deste aparelho é diferente da usada no Drive. Digite a senha de novo.'); gravar(K_CHAVE, null); chaveMem = null; return false; }
        try { remoto = await decifrar(env, c.k); } catch (e) { definirEstado('senha', 'Não foi possível abrir os dados do Drive com esta senha.'); gravar(K_CHAVE, null); chaveMem = null; return false; }
      }
      const local = pacote(app.db), junto = remoto ? pacote(mesclar(local, remoto)) : local;
      const hLocal = hash(JSON.stringify(local)), hJunto = hash(JSON.stringify(junto));
      if (hJunto !== hLocal) {
        aplicandoSync = true;
        try { for (const col of Object.keys(COLS)) app.db[col] = junto[col]; app.db.exclusoes = junto.exclusoes; await app.salvarSemSync(); } finally { aplicandoSync = false; }
        try { app.aoReceberSync && app.aoReceberSync(); } catch (e) { /* ignora */ }
      }
      if (!remoto || hash(JSON.stringify(pacote(remoto))) !== hJunto) {
        await t.enviar(JSON.stringify(await cifrar(Object.assign({}, junto, { em: Date.now() }), c.k, c.salt, c.iter)));
      }
      guardarSnapshot(app.db);
      definirEstado('ok');
      return true;
    } catch (e) {
      const m = String(e && e.message || e);
      if (/reconectar/.test(m)) definirEstado('reconectar', 'A conexão com o Google Drive expirou. Conecte de novo.');
      else definirEstado('erro', 'Sem internet ou o Drive não respondeu. Tento de novo depois.');
      return false;
    }
  })().finally(() => { rodando = null; if (deNovo) { deNovo = false; agendarSync(1500); } });
  return rodando;
}
/** Sincroniza alguns segundos depois da última alteração (junta várias alterações numa ida só). */
export function agendarSync(ms = 4000) { if (!syncAtiva() || aplicandoSync) return; clearTimeout(timer); timer = setTimeout(sincronizar, ms); }

/**
 * Liga a sincronização neste aparelho com a senha informada.
 * Se já existe um arquivo no Drive (outro aparelho ligou antes), confere a senha com ele.
 * Devolve { ok, msg }.
 */
export async function ativarSync(senha) {
  const t = transporteAtual();
  if (!t) return { ok: false, msg: 'Atualize o app para usar a sincronização.' };
  if (t.pronto && !t.pronto()) return { ok: false, msg: 'Conecte o Google Drive primeiro.' };
  if (!criptoDisponivel()) return { ok: false, msg: 'Este navegador não permite criptografia. Use um navegador atualizado.' };
  let txt;
  try { txt = await t.baixar(); } catch (e) { return { ok: false, msg: /reconectar/.test(String(e.message)) ? 'Conecte o Google Drive de novo.' : 'Sem internet ou o Drive não respondeu.' }; }
  let salt = novoSalt(), iter = ITER, env = null;
  if (txt) { try { env = JSON.parse(txt); salt = env.salt; iter = env.iter || ITER; } catch (e) { env = null; } }
  const k = await derivarChave(senha, salt, iter);
  if (env) { try { await decifrar(env, k); } catch (e) { return { ok: false, msg: 'Senha diferente da usada no outro aparelho. Confira e tente de novo.' }; } }
  gravar(K_SNAP, null);   // primeira vez neste aparelho: tudo o que está aqui conta como alteração
  await guardarChave(k, salt, iter);
  const ok = await sincronizar();
  return ok ? { ok: true, msg: env ? 'Pronto! Os dados dos outros aparelhos foram trazidos para cá.' : 'Pronto! Seus dados estão no Drive, criptografados.' } : { ok: false, msg: estadoSync.msg || 'Não foi possível sincronizar agora.' };
}
export function desativarSync() { gravar(K_CHAVE, null); gravar(K_SNAP, null); chaveMem = null; definirEstado('desligada'); }
