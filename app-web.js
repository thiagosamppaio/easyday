// EasyDay Web (navegador do computador): login com Google, sincronização pelo Drive e bloqueio com PIN.
// No APK nada disto é usado (lá a sincronização passa pela ponte nativa).
import { app } from './app-dados.js';
import { definirTransporte, sincronizar, estadoSync, temSenha } from './app-sync.js';

/** ID do cliente "Aplicativo da Web" criado no Google Cloud (projeto EasyDay). */
export const WEB_CLIENT_ID = '37457195471-8m1tmqqgdtuimi0e5j6bhnkulo5b407t.apps.googleusercontent.com';
const ESCOPO = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files';
const SYNC = 'easyday-sync.json', K_TOKEN = 'easyday.web.token', K_LOGADO = 'easyday.web.logado', K_PIN = 'easyday.web.pin';

export const ehWeb = () => !app.nativo;
const lerJ = (s, k) => { try { return JSON.parse(s.getItem(k)); } catch (e) { return null; } };
const gravarJ = (s, k, v) => { try { if (v === null) s.removeItem(k); else s.setItem(k, JSON.stringify(v)); } catch (e) { /* ignora */ } };

// ---------- login com Google (Google Identity Services, sem servidor) ----------
let token = lerJ(sessionStorage, K_TOKEN);
let gis = null;
function carregarGIS() {
  if (gis) return gis;
  gis = new Promise((ok, erro) => {
    if (window.google && google.accounts && google.accounts.oauth2) return ok();
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => ok(); s.onerror = () => { gis = null; erro(new Error('Sem internet para entrar com o Google')); };
    document.head.appendChild(s);
  });
  return gis;
}
export const webConectado = () => !!(token && token.exp > Date.now() + 60000);
export const jaEntrouAntes = () => !!localStorage.getItem(K_LOGADO);
/** Abre a janelinha do Google (precisa vir de um clique). */
export async function entrarComGoogle() {
  await carregarGIS();
  return new Promise((ok, erro) => {
    const cli = google.accounts.oauth2.initTokenClient({
      client_id: WEB_CLIENT_ID, scope: ESCOPO,
      callback: r => {
        if (r.error || !r.access_token) return erro(new Error(r.error || 'Login cancelado'));
        token = { v: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 };
        gravarJ(sessionStorage, K_TOKEN, token); try { localStorage.setItem(K_LOGADO, '1'); } catch (e) { /* ignora */ }
        ok(true);
      },
      error_callback: e => erro(new Error(e && e.type === 'popup_closed' ? 'Login cancelado' : 'A janela do Google foi bloqueada. Permita pop-ups para este site.')),
    });
    cli.requestAccessToken({ prompt: jaEntrouAntes() ? '' : 'consent' });
  });
}
function sairGoogle() {
  if (token && window.google && google.accounts && google.accounts.oauth2) { try { google.accounts.oauth2.revoke(token.v, () => {}); } catch (e) { /* ignora */ } }
  token = null; gravarJ(sessionStorage, K_TOKEN, null);
}

// ---------- Drive (REST) ----------
async function drive(url, opt = {}) {
  if (!webConectado()) throw new Error('reconectar');
  const r = await fetch(url, Object.assign({}, opt, { headers: Object.assign({ Authorization: 'Bearer ' + token.v }, opt.headers || {}) }));
  if (r.status === 401) { token = null; gravarJ(sessionStorage, K_TOKEN, null); throw new Error('reconectar'); }
  if (!r.ok) throw new Error('Drive ' + r.status);
  return r;
}
const q = s => encodeURIComponent(s);
async function idSync() {
  const r = await drive(`${API}?fields=files(id)&orderBy=modifiedTime%20desc&q=${q(`name='${SYNC}' and trashed=false`)}`);
  const j = await r.json(); return j.files && j.files[0] ? j.files[0].id : null;
}
async function idPasta() {
  const r = await drive(`${API}?fields=files(id)&q=${q("name='EasyDay' and mimeType='application/vnd.google-apps.folder' and trashed=false")}`);
  const j = await r.json(); if (j.files && j.files[0]) return j.files[0].id;
  const c = await drive(`${API}?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'EasyDay', mimeType: 'application/vnd.google-apps.folder' }) });
  return (await c.json()).id;
}
const transporteWeb = {
  pronto: () => webConectado(),
  async baixar() { const id = await idSync(); if (!id) return null; return (await drive(`${API}/${id}?alt=media`)).text(); },
  async enviar(txt) {
    const id = await idSync();
    if (id) { await drive(`${UP}/${id}?uploadType=media&fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: txt }); return true; }
    const pasta = await idPasta(), lim = 'easyday' + Date.now();
    const corpo = `--${lim}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: SYNC, mimeType: 'application/json', parents: [pasta] })}\r\n--${lim}\r\nContent-Type: application/json\r\n\r\n${txt}\r\n--${lim}--`;
    await drive(`${UP}?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + lim }, body: corpo });
    return true;
  },
};

// ---------- bloqueio com PIN ----------
async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join(''); }
export const temPin = () => !!lerJ(localStorage, K_PIN);
export async function definirPin(pin) {
  if (!pin) { gravarJ(localStorage, K_PIN, null); return; }
  const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
  gravarJ(localStorage, K_PIN, { salt, h: await sha(salt + ':' + pin) });
}
async function pinConfere(pin) { const p = lerJ(localStorage, K_PIN); return !!p && (await sha(p.salt + ':' + pin)) === p.h; }
const MIN_INATIVO = 5;
let travado = false, ultimoUso = Date.now(), erros = 0;
export function travar() {
  if (!temPin() || travado) return;
  travado = true;
  const el = document.createElement('div'); el.id = 'trava';
  el.innerHTML = `<form class="trava-box" autocomplete="off"><div class="trava-marca"><b>E</b>EasyDay</div><p>Agenda bloqueada. Digite seu PIN.</p>
  <input name="pin" type="password" inputmode="numeric" maxlength="8" autocomplete="off" aria-label="PIN" autofocus>
  <div class="trava-erro"></div><button class="btn pri" type="submit">Desbloquear</button>
  <button class="link trava-sair" type="button">Esqueci o PIN (sair deste computador)</button></form>`;
  document.body.appendChild(el); document.body.classList.add('travado');
  const f = el.querySelector('form');
  setTimeout(() => f.pin.focus(), 50);
  f.addEventListener('submit', async e => {
    e.preventDefault();
    if (await pinConfere(f.pin.value)) { travado = false; erros = 0; el.remove(); document.body.classList.remove('travado'); ultimoUso = Date.now(); return; }
    erros++; f.pin.value = ''; f.querySelector('.trava-erro').textContent = erros >= 5 ? 'PIN incorreto várias vezes. Se esqueceu, use "Sair deste computador".' : 'PIN incorreto.';
  });
  el.querySelector('.trava-sair').addEventListener('click', () => sairDesteComputador());
}
/** Apaga todos os dados deste navegador (agenda, chave de sincronização, PIN) e recarrega. */
export function sairDesteComputador() {
  if (!confirm('Sair deste computador?\n\nA agenda, as evoluções e a senha de sincronização serão apagadas DESTE navegador. No celular e no Drive tudo continua.')) return;
  sairGoogle();
  try { Object.keys(localStorage).filter(k => /^(easyday|agenda)/.test(k)).forEach(k => localStorage.removeItem(k)); } catch (e) { /* ignora */ }
  try { sessionStorage.clear(); } catch (e) { /* ignora */ }
  const r = indexedDB.deleteDatabase('agenda');
  const fim = () => location.reload();
  r.onsuccess = fim; r.onerror = fim; r.onblocked = fim; setTimeout(fim, 1500);
}

// ---------- início ----------
export function iniciarWeb() {
  if (!ehWeb()) return;
  app.web = true;
  definirTransporte(transporteWeb);
  if (temPin()) travar();
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => addEventListener(ev, () => { ultimoUso = Date.now(); }, { passive: true }));
  setInterval(() => { if (!travado && temPin() && Date.now() - ultimoUso > MIN_INATIVO * 60000) travar(); }, 20000);
  // o token do Google dura 1 hora; perto de vencer, a sincronização pede um clique para renovar
  setInterval(() => { if (temSenha() && !webConectado() && estadoSync.fase !== 'reconectar') sincronizar(); }, 60000);
}
