// Agenda fechada: períodos bloqueados (férias, folga, capacitação…) e horário de atendimento.
import { esc, ic, uid, today, addDays, fmtDM, fmtShort, DOW_LONGO, plural } from './app-util.js';
import { app, salvar, tocar, registrarExclusao, marcarDesfazer } from './app-dados.js';
import { periodos, expediente, periodosDoDia, turnosDoDia, textoTurnos, ocorrenciasNoPeriodo, evTitulo } from './app-regras.js';
import { acoes, forms, aoMudar, abrirFolha, fecharFolha, cabecalho, aviso } from './app-ui.js';

const MOTIVOS = ['Férias', 'Folga', 'Capacitação', 'Reunião', 'Licença', 'Feriado municipal', 'Ponto facultativo', 'Evento'];
const textoPeriodo = p => {
  const datas = !p.ate || p.ate === p.de ? fmtShort(p.de) : fmtDM(p.de) + ' a ' + fmtDM(p.ate);
  return datas + (p.diaTodo ? '' : ' · ' + p.ini + '–' + p.fim);
};

/** Faixa mostrada no topo do dia quando a agenda está fechada (inteira ou em parte). */
export function faixaFechado(day) {
  return periodosDoDia(day).map(p => `<button class="fech-faixa" data-act="fechadoEditar" data-id="${p.id}">${ic('lock')}<span><b>Agenda fechada${p.diaTodo ? '' : ' ' + p.ini + '–' + p.fim}</b> · ${esc(p.motivo || 'sem motivo')}${p.ate && p.ate !== p.de ? ` <small>(${fmtDM(p.de)} a ${fmtDM(p.ate)})</small>` : ''}</span></button>`).join('');
}

// ---------- lista de períodos ----------
export function resumoFechado() {
  const t0 = today(), vindo = periodos().filter(p => (p.ate || p.de) >= t0).length, ex = expediente();
  return { vindo, expediente: ex && ex.ativo ? 'ligado' : 'desligado' };
}
acoes.fechadoLista = () => {
  const t0 = today(), ps = periodos().slice().sort((a, b) => a.de.localeCompare(b.de));
  const vindo = ps.filter(p => (p.ate || p.de) >= t0), passados = ps.filter(p => (p.ate || p.de) < t0).reverse();
  const linha = p => `<button class="item" data-act="fechadoEditar" data-id="${p.id}">${ic('lock')}<div class="grow"><div class="t">${esc(p.motivo || 'Agenda fechada')}</div><div class="meta cap">${textoPeriodo(p)}</div></div>${ic('r')}</button>`;
  abrirFolha(cabecalho('Agenda fechada') + `<p class="note top">Períodos em que você não atende: férias, folga, capacitação, reunião. A agenda mostra esses dias como fechados e avisa se você tentar marcar algo neles.</p>
  <div class="btns"><button class="btn pri" data-act="fechadoNovo">${ic('plus')}Fechar um período</button></div>
  ${vindo.length ? `<h2>Agora e próximos</h2><div class="sec">${vindo.map(linha).join('')}</div>` : '<div class="empty sm">Nenhum período fechado daqui para a frente.</div>'}
  ${passados.length ? `<details class="dicas"><summary>Anteriores (${passados.length})</summary><div class="sec">${passados.slice(0, 30).map(linha).join('')}</div></details>` : ''}`);
};

// ---------- criar / editar período ----------
function formPeriodo(p) {
  const novo = !p.id;
  abrirFolha(cabecalho(novo ? 'Fechar agenda' : 'Período fechado') + `<form data-form="fechado" data-id="${p.id || ''}">
  <div class="f"><label class="l">Motivo</label><input class="in" name="motivo" value="${esc(p.motivo || '')}" list="listaMotivos" placeholder="Ex.: Férias, Capacitação" maxlength="60" ${novo ? 'autofocus' : ''}><datalist id="listaMotivos">${MOTIVOS.map(m => `<option value="${m}">`).join('')}</datalist></div>
  <div class="f g2"><div><label class="l">De</label><input class="in" type="date" name="de" value="${p.de || today()}" required></div><div><label class="l">Até</label><input class="in" type="date" name="ate" value="${p.ate || p.de || today()}" required></div></div>
  <div class="f sec"><div class="item"><div class="grow"><div class="t">O dia todo</div><div class="meta">Desligue para fechar só um horário (ex.: reunião das 14h às 17h)</div></div><label class="tog"><input type="checkbox" name="diaTodo" ${p.diaTodo !== false ? 'checked' : ''}><span></span></label></div></div>
  <div class="f g2 fech-horas" ${p.diaTodo !== false ? 'hidden' : ''}><div><label class="l">Das</label><input class="in" type="time" name="ini" value="${p.ini || '08:00'}"></div><div><label class="l">Às</label><input class="in" type="time" name="fim" value="${p.fim || '12:00'}"></div></div>
  <div class="btns"><button class="btn pri" type="submit">${novo ? 'Fechar agenda' : 'Salvar'}</button>${novo ? '' : `<button class="btn dan" type="button" data-act="fechadoExcluir" data-id="${p.id}">${ic('trash')}Reabrir (excluir)</button>`}</div></form>`);
}
acoes.fechadoNovo = el => formPeriodo({ de: (el && el.dataset.day) || today(), diaTodo: true });
acoes.fechadoEditar = el => { const p = periodos().find(x => x.id === el.dataset.id); if (p) formPeriodo(p); };
aoMudar.push(el => {
  const f = el.form; if (!f || f.dataset.form !== 'fechado') return;
  if (el.name === 'diaTodo') f.querySelector('.fech-horas').hidden = el.checked;
  if (el.name === 'de' && (!f.ate.value || f.ate.value < el.value)) f.ate.value = el.value;
});
forms.fechado = f => {
  const de = f.de.value, ate = f.ate.value || de, diaTodo = f.diaTodo.checked, ini = f.ini.value, fim = f.fim.value;
  if (!de) return aviso('Informe a data');
  if (ate < de) return aviso('A data final precisa ser depois da inicial');
  if (addDays(de, 400) < ate) return aviso('Período longo demais (máx. 400 dias)');
  if (!diaTodo && (!ini || !fim || fim <= ini)) return aviso('Confira o horário: o fim precisa ser depois do início');
  const dados = { tipo: 'periodo', motivo: f.motivo.value.trim(), de, ate, diaTodo, ini: diaTodo ? '' : ini, fim: diaTodo ? '' : fim };
  let p = f.dataset.id && periodos().find(x => x.id === f.dataset.id);
  if (p) Object.assign(p, dados); else { p = Object.assign({ id: uid() }, dados); app.db.bloqueios.push(p); }
  tocar(p); salvar(); app.render();
  const afetados = ocorrenciasNoPeriodo(p);
  if (!afetados.length) { fecharFolha(); return aviso('Agenda fechada: ' + textoPeriodo(p)); }
  // há compromissos já marcados no período: mostra e oferece marcar como desmarcados (sem apagar nada)
  const lista = afetados.slice(0, 8).map(o => `<div class="item"><div class="grow"><div class="t">${esc(evTitulo(o.ev))}</div><div class="meta cap">${fmtShort(o.data)} · ${o.ini}${o.fim ? '–' + o.fim : ''}</div></div></div>`).join('');
  abrirFolha(cabecalho('Agenda fechada') + `<p class="note top">O período foi salvo. Já há <b>${plural(afetados.length, 'item marcado', 'itens marcados')}</b> nele:</p>
  <div class="sec">${lista}${afetados.length > 8 ? `<div class="item"><div class="meta">e mais ${afetados.length - 8}…</div></div>` : ''}</div>
  <div class="btns"><button class="btn pri" data-act="fechadoDesmarcar" data-id="${p.id}">Marcar como “Desmarcou”</button><button class="btn" data-act="fecharFolha">Deixar como estão</button></div>
  <div class="hint">“Desmarcou” não apaga nada: o item continua na agenda, riscado, e para de lembrar. Dá para mudar depois, um por um.</div>`);
};
acoes.fecharFolha = () => fecharFolha();
acoes.fechadoDesmarcar = el => {
  const p = periodos().find(x => x.id === el.dataset.id); if (!p) return;
  marcarDesfazer();
  const afetados = ocorrenciasNoPeriodo(p);
  for (const o of afetados) {
    const ev = o.ev, k = o.orig;
    ev.occ = ev.occ || {};
    ev.occ[k] = Object.assign({}, ev.occ[k] || {}, { status: ev.tipo === 'atendimento' ? 'desmarcou' : 'naofeito' });
    tocar(ev);
  }
  salvar(); fecharFolha(); app.render(); aviso(plural(afetados.length, 'item marcado', 'itens marcados') + ' como desmarcado', true);
};
acoes.fechadoExcluir = el => {
  marcarDesfazer();
  app.db.bloqueios = app.db.bloqueios.filter(x => x.id !== el.dataset.id); registrarExclusao('bloqueio', el.dataset.id);
  salvar(); fecharFolha(); app.render(); aviso('Agenda reaberta nesse período', true);
};

// ---------- horário de atendimento ----------
const ORDEM = [1, 2, 3, 4, 5, 6, 0];
export function textoExpediente() {
  const ex = expediente(); if (!ex || !ex.ativo) return 'Desligado';
  const dias = ORDEM.filter(d => ((ex.dias || {})[d] || []).length);
  return dias.length ? dias.map(d => DOW_LONGO[d].slice(0, 3) + ' ' + textoTurnos(ex.dias[d])).join(' · ') : 'Nenhum dia marcado';
}
acoes.expediente = () => {
  const ex = expediente() || { ativo: false, dias: {} };
  const linha = d => { const ts = (ex.dias || {})[d] || [], t1 = ts[0] || {}, t2 = ts[1] || {};
    return `<div class="exp-dia ${ts.length ? '' : 'off'}" data-d="${d}"><label class="exp-nome"><input type="checkbox" name="d${d}" ${ts.length ? 'checked' : ''}><span class="cap">${DOW_LONGO[d]}</span></label>
    <div class="exp-turnos"><input class="in" type="time" name="i${d}a" value="${t1.ini || ''}" aria-label="Início"><span>às</span><input class="in" type="time" name="f${d}a" value="${t1.fim || ''}" aria-label="Fim">
    <details ${t2.ini ? 'open' : ''}><summary>+ 2º turno</summary><input class="in" type="time" name="i${d}b" value="${t2.ini || ''}" aria-label="Início 2º turno"><span>às</span><input class="in" type="time" name="f${d}b" value="${t2.fim || ''}" aria-label="Fim 2º turno"></details></div></div>`; };
  abrirFolha(cabecalho('Horário de atendimento') + `<form data-form="expediente"><p class="note top">Os dias e horários em que você atende. Fora deles a agenda aparece fechada e o app avisa se você marcar um <b>atendimento</b> (compromissos e atividades não são afetados).</p>
  <div class="f sec"><div class="item"><div class="grow"><div class="t">Usar horário de atendimento</div></div><label class="tog"><input type="checkbox" name="ativo" ${ex.ativo ? 'checked' : ''}><span></span></label></div></div>
  <div class="exp">${ORDEM.map(linha).join('')}</div>
  <div class="btns"><button class="btn pri" type="submit">Salvar</button></div></form>`);
};
aoMudar.push(el => {
  const f = el.form; if (!f || f.dataset.form !== 'expediente' || !/^d\d$/.test(el.name)) return;
  const box = el.closest('.exp-dia'); box.classList.toggle('off', !el.checked);
  const d = el.name.slice(1);
  if (el.checked && !f['i' + d + 'a'].value) { f['i' + d + 'a'].value = '07:00'; f['f' + d + 'a'].value = '13:00'; }
});
forms.expediente = f => {
  const dias = {};
  for (const d of ORDEM) {
    if (!f['d' + d].checked) continue;
    const ts = [];
    for (const s of ['a', 'b']) {
      const ini = f['i' + d + s].value, fim = f['f' + d + s].value;
      if (!ini && !fim) continue;
      if (!ini || !fim || fim <= ini) return aviso('Confira o horário de ' + DOW_LONGO[d] + ': o fim precisa ser depois do início');
      ts.push({ ini, fim });
    }
    if (!ts.length) return aviso('Informe o horário de ' + DOW_LONGO[d] + ' ou desmarque o dia');
    dias[d] = ts.sort((a, b) => a.ini.localeCompare(b.ini));
  }
  let ex = expediente();
  if (!ex) { ex = { id: 'expediente', tipo: 'expediente' }; app.db.bloqueios.push(ex); }
  Object.assign(ex, { ativo: f.ativo.checked, dias });
  tocar(ex); salvar(); fecharFolha(); app.render(); aviso('Horário de atendimento salvo');
};
export { turnosDoDia };
