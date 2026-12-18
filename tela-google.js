// Tela "Google Agenda" (Mais) e cartões dos eventos do Google dentro da agenda.
import { esc, ic, fmtShort, fmtDM } from './app-util.js';
import { app } from './app-dados.js';
import { acoes, forms, aoMudar, abrirFolha, fecharFolha, cabecalho, aviso, cartaoOcorrencia } from './app-ui.js';
import { gcalDisponivel, gcalPermitido, pedirPermissaoAgenda, gcalAgendas, cfgG, externosDoDia, enviarGoogle, apagarCopiasGoogle, limparCacheGoogle, abrirNoGoogle } from './app-gcal.js';

// ---------- cartões ----------
export function cartaoExterno(e) {
  return `<button class="card ev ext" data-act="gExterno" data-id="${e.id}" data-ini="${e.ini}" style="--c:${esc(e.cor || '#888')}">
  <div class="time">${e.diaTodo ? '<b class="dt">dia todo</b>' : `<b>${e.hIni}</b><span>${e.hFim}</span>`}</div>
  <div class="body"><div class="t">${esc(e.titulo)}</div><div class="meta"><span class="g-tag">${ic('cal')}Google${e.agenda ? ' · ' + esc(e.agenda) : ''}</span>${e.local ? ' · ' + esc(e.local) : ''}</div></div></button>`;
}
/** Lista do dia misturando os compromissos do EasyDay com os do Google, pela hora. */
export function listaComExternos(ocs, day, conf) {
  const ex = externosDoDia(day);
  if (!ex.length) return ocs.map(o => cartaoOcorrencia(o, conf)).join('');
  const todos = ocs.map(o => ({ h: o.ini, html: () => cartaoOcorrencia(o, conf) }))
    .concat(ex.map(e => ({ h: e.diaTodo ? '' : e.hIni, html: () => cartaoExterno(e) })));
  return todos.sort((a, b) => a.h.localeCompare(b.h)).map(x => x.html()).join('');
}
export const qtdExternos = day => externosDoDia(day).length;
let ultimoExterno = [];
acoes.gExterno = el => {
  const dia = new Date(+el.dataset.ini), day = `${dia.getFullYear()}-${String(dia.getMonth() + 1).padStart(2, '0')}-${String(dia.getDate()).padStart(2, '0')}`;
  const e = externosDoDia(day).find(x => String(x.id) === el.dataset.id) || ultimoExterno.find(x => String(x.id) === el.dataset.id);
  if (!e) return;
  abrirFolha(cabecalho('Google Agenda') + `<div class="g-det"><h3>${esc(e.titulo)}</h3>
  <p>${ic('clock')}${fmtShort(day)}${e.diaTodo ? ' · dia todo' : ' · ' + e.hIni + '–' + e.hFim}</p>${e.local ? `<p>${ic('pin')}${esc(e.local)}</p>` : ''}<p>${ic('cal')}${esc(e.agenda || 'Google')}</p></div>
  <p class="hint">Este evento é do Google Agenda: aparece aqui só para você ver tudo junto. Para mudar, abra no Google Agenda.</p>
  <div class="btns"><button class="btn pri" data-act="gAbrir" data-id="${e.id}">${ic('send')}Abrir no Google Agenda</button></div>`);
};
acoes.gAbrir = el => { fecharFolha(); abrirNoGoogle(el.dataset.id); };

// ---------- tela de ajustes ----------
export function resumoGoogle() {
  if (!gcalDisponivel()) return '';
  const g = cfgG(), partes = [];
  if (g.enviar && g.cal) partes.push('enviando para “' + (g.nomeCal || 'agenda') + '”');
  if ((g.importar || []).length) partes.push('mostrando ' + g.importar.length + (g.importar.length > 1 ? ' agendas' : ' agenda'));
  return partes.length ? partes.join(' · ') : 'Desligado';
}
acoes.google = async () => {
  if (!gcalPermitido()) {
    abrirFolha(cabecalho('Google Agenda') + `<p class="note top">O EasyDay pode <b>mostrar aqui</b> os eventos do seu Google Agenda e <b>copiar a sua agenda</b> para uma agenda “EasyDay” no Google, para você (ou o Claude) ver tudo junto.</p>
    <p class="hint">Atendimentos vão só com as iniciais do paciente (ou nem isso, se preferir). Evoluções, prontuário e anotações nunca saem do app.</p>
    <div class="btns"><button class="btn pri" data-act="gPermitir">${ic('cal')}Permitir acesso à agenda</button></div>`);
    return;
  }
  const g = cfgG(), ags = gcalAgendas();
  const google = ags.filter(a => /google/i.test(a.tipo)), outras = ags.filter(a => !/google/i.test(a.tipo));
  const destino = ags.filter(a => a.escrever);
  const easy = destino.find(a => /^easyday$/i.test(a.nome.trim()));
  if (!g.cal && easy) { g.cal = String(easy.id); g.nomeCal = easy.nome; }
  const linhaImp = a => `<label class="item g-ag"><i class="g-cor" style="--c:${esc(a.cor)}"></i><div class="grow"><div class="t">${esc(a.nome)}</div><div class="meta">${esc(a.conta)}</div></div><input type="checkbox" name="imp" value="${a.id}" ${(g.importar || []).map(String).includes(String(a.id)) ? 'checked' : ''} ${String(a.id) === String(g.cal) ? 'disabled' : ''}></label>`;
  abrirFolha(cabecalho('Google Agenda') + `<form data-form="google">
  <h2>Enviar a agenda do EasyDay para o Google</h2>
  <div class="sec"><div class="item"><div class="grow"><div class="t">Copiar para o Google Agenda</div><div class="meta">Próximos 60 dias, atualizado a cada alteração</div></div><label class="tog"><input type="checkbox" name="enviar" ${g.enviar ? 'checked' : ''}><span></span></label></div></div>
  <div class="g-env" ${g.enviar ? '' : 'hidden'}>
    <div class="f"><label class="l">Agenda de destino</label><select class="in" name="cal"><option value="">Escolha…</option>${destino.map(a => `<option value="${a.id}" ${String(a.id) === String(g.cal) ? 'selected' : ''}>${esc(a.nome)} — ${esc(a.conta)}</option>`).join('')}</select>
    ${easy ? '' : `<div class="hint">Recomendado: crie uma agenda chamada <b>EasyDay</b> no Google Agenda (no computador: calendar.google.com › Outras agendas › <b>+</b> › Criar nova agenda). Depois volte aqui; ela aparece na lista em alguns minutos.</div>`}</div>
    <div class="f"><label class="l">Atendimentos no Google</label><select class="in" name="atend">
      <option value="iniciais" ${g.atend === 'iniciais' ? 'selected' : ''}>Com as iniciais (ex.: Atendimento · M. F.)</option>
      <option value="horario" ${g.atend === 'horario' ? 'selected' : ''}>Só o horário (sem identificar o paciente)</option>
      <option value="nao" ${g.atend === 'nao' ? 'selected' : ''}>Não enviar atendimentos</option></select></div>
    <div class="sec"><div class="item"><div class="grow"><div class="t">Enviar também tarefas com prazo</div><div class="meta">Como evento de dia todo</div></div><label class="tog"><input type="checkbox" name="tarefas" ${g.tarefas !== false ? 'checked' : ''}><span></span></label></div></div>
    ${g.ultimo ? `<div class="hint">Último envio: ${fmtDM(g.ultimo.slice(0, 10))} às ${new Date(g.ultimo).toTimeString().slice(0, 5)}${g.erro ? ' · <b>erro: ' + esc(g.erro) + '</b>' : ''}</div>` : ''}
  </div>
  <h2>Mostrar eventos do Google no EasyDay</h2>
  <p class="hint">Marque as agendas que você quer ver junto (ex.: a da coordenação). Elas aparecem com a etiqueta “Google” e só podem ser alteradas no Google Agenda.</p>
  <div class="sec">${google.concat(outras).filter(a => !/^easyday$/i.test(a.nome.trim())).map(linhaImp).join('') || '<div class="item"><div class="meta">Nenhuma agenda encontrada no celular.</div></div>'}</div>
  <div class="btns"><button class="btn pri" type="submit">Salvar</button>${g.enviar && g.cal ? `<button class="btn" type="button" data-act="gEnviarJa">${ic('rep')}Enviar agora</button>` : ''}</div></form>`);
};
acoes.gPermitir = async () => {
  const ok = await pedirPermissaoAgenda();
  if (ok) acoes.google(); else aviso('Sem permissão. Libere “Agenda” nas permissões do EasyDay.');
};
aoMudar.push(el => {
  const f = el.form; if (!f || f.dataset.form !== 'google') return;
  if (el.name === 'enviar') f.querySelector('.g-env').hidden = !el.checked;
  if (el.name === 'cal') f.querySelectorAll('[name=imp]').forEach(c => { c.disabled = c.value === el.value; if (c.disabled) c.checked = false; });
});
forms.google = async f => {
  const g = cfgG(), antes = { enviar: g.enviar, cal: g.cal };
  const enviar = f.enviar.checked, cal = f.cal.value;
  if (enviar && !cal) return aviso('Escolha a agenda de destino');
  const ags = gcalAgendas(), escolhida = ags.find(a => String(a.id) === cal);
  if (enviar && escolhida && !/^easyday$/i.test(escolhida.nome.trim()) && !confirm('A agenda escolhida não se chama “EasyDay”. As cópias vão se misturar com seus outros eventos (dá para apagar depois desligando o envio). Continuar?')) return;
  // desligou ou trocou de agenda: tira as cópias antigas
  if (antes.enviar && antes.cal && (!enviar || antes.cal !== cal)) apagarCopiasGoogle();
  Object.assign(g, { enviar, cal, nomeCal: escolhida ? escolhida.nome : '', atend: f.atend.value, tarefas: f.tarefas.checked,
    importar: [...f.querySelectorAll('[name=imp]:checked')].map(c => c.value) });
  app.salvarSemSync(); limparCacheGoogle(); fecharFolha(); app.render();
  if (enviar) { aviso('Enviando para o Google Agenda…'); const r = await enviarGoogle(); aviso(r.ok ? 'Google Agenda atualizado' : 'Não foi possível enviar: ' + r.msg); }
  else aviso('Google Agenda salvo');
};
acoes.gEnviarJa = async () => { aviso('Enviando…'); const r = await enviarGoogle(); fecharFolha(); aviso(r.ok ? 'Google Agenda atualizado' : 'Não foi possível enviar: ' + r.msg); };
