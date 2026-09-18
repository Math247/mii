/**
 * Tela. Toda a decisão vive em regras.js e todo o acesso a dados em store.js —
 * aqui só se desenha e se escuta clique.
 */
import {
  fila,
  ciclo,
  ultimaParte,
  parFeito,
  dataDoPar,
  ocupadasEm,
  ativas,
  porId,
  partesDe,
  sugerir,
  avaliar,
  parceriasRestantes,
} from "./regras.js";
import * as store from "./store.js";

let estado = { irmas: [], designacoes: [], config: { template: store.TEMPLATE_PADRAO } };
let rascunho = null; // { data, linhas: [{ parte, principalId, ajudanteId }] }

const el = (id) => document.getElementById(id);
const limpar = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
function cria(tag, cls, txt) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt != null) n.textContent = txt;
  return n;
}

const nome = (id) => porId(estado.irmas, id)?.nome ?? "—";
const primeiro = (id) => nome(id).split(" ")[0];
const brDia = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—");
const mesDe = (iso) => (iso ? iso.slice(0, 7) : "");
function brCompleto(iso) {
  if (!iso) return "—";
  const [ano, mes, dia] = iso.split("-");
  const semana = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  return `${semana[new Date(+ano, +mes - 1, +dia).getDay()]}, ${dia}/${mes}/${ano}`;
}

function avisar(texto) {
  const b = el("banner");
  limpar(b);
  b.hidden = !texto;
  if (texto) b.appendChild(cria("span", null, texto));
}

/** Envolve uma ação de escrita: trava o botão, recarrega e redesenha. */
async function executar(botao, acao) {
  if (botao) botao.disabled = true;
  try {
    await acao();
    estado = await store.carregarTudo();
    avisar("");
    desenhar();
  } catch (erro) {
    avisar(erro.message);
  } finally {
    if (botao) botao.disabled = false;
  }
}

/* ---------- rascunho da semana ---------- */

function contexto(indiceIgnorado) {
  const bloqueadas = [];
  const paresExtras = [];
  rascunho?.linhas.forEach((l, i) => {
    if (i === indiceIgnorado) return;
    if (l.principalId) bloqueadas.push(l.principalId);
    if (l.ajudanteId) bloqueadas.push(l.ajudanteId);
    if (l.principalId && l.ajudanteId) paresExtras.push([l.principalId, l.ajudanteId]);
  });
  return { bloqueadas, paresExtras };
}

function sugestao(indiceIgnorado, paresAMais = []) {
  const { bloqueadas, paresExtras } = contexto(indiceIgnorado);
  return sugerir({
    irmas: estado.irmas,
    designacoes: estado.designacoes,
    data: rascunho.data,
    bloqueadas,
    paresExtras: [...paresExtras, ...paresAMais],
  });
}

function montarSemana(quantas) {
  rascunho = { data: el("f-data").value, linhas: [] };
  for (let i = 0; i < quantas; i++) {
    const s = sugestao(-1);
    rascunho.linhas.push({ parte: "", principalId: s?.principalId ?? "", ajudanteId: s?.ajudanteId ?? "" });
  }
  desenharRascunho();
}

function resugerir(indice) {
  const atual = rascunho.linhas[indice];
  const jaTentado = atual.principalId && atual.ajudanteId ? [[atual.principalId, atual.ajudanteId]] : [];
  const s = sugestao(indice, jaTentado);
  if (!s) {
    avisar("Não sobrou outra combinação possível para esta dupla.");
    return;
  }
  atual.principalId = s.principalId;
  atual.ajudanteId = s.ajudanteId;
  desenharRascunho();
}

function selectDaLinha(papel, linha, indice) {
  const campo = papel === "principalId" ? "principalId" : "ajudanteId";
  const s = document.createElement("select");
  s.id = `slot-${campo}-${indice}`;
  const { bloqueadas } = contexto(indice);
  const ocupadas = ocupadasEm(estado.designacoes, rascunho.data);
  s.appendChild(new Option("—", ""));
  fila(estado.irmas, estado.designacoes).forEach((i, pos) => {
    if (campo === "principalId" && i.soAjudante) return;
    let texto = `${i.nome} · ${pos + 1}º na fila`;
    const u = ultimaParte(estado.designacoes, i.id);
    if (campo === "principalId" && u?.papel === "principal") texto += " · foi principal";
    if (campo === "ajudanteId" && u?.papel === "ajudante") texto += " · foi ajudante";
    if (campo === "ajudanteId" && linha.principalId && parFeito(estado.designacoes, linha.principalId, i.id)) {
      texto += ` · já fez com ${primeiro(linha.principalId)}`;
    }
    if (ocupadas.has(i.id) || bloqueadas.includes(i.id)) texto += " · já está nesta noite";
    s.appendChild(new Option(texto, i.id));
  });
  s.value = linha[campo] || "";
  s.onchange = () => { linha[campo] = s.value; desenharRascunho(); };
  return s;
}

function desenharRascunho() {
  const box = el("rascunho");
  limpar(box);
  el("acoes-rascunho").hidden = !rascunho;
  if (!rascunho) return;
  if (!rascunho.linhas.length) {
    box.appendChild(cria("p", "empty", "Nenhuma dupla no rascunho."));
    return;
  }
  rascunho.linhas.forEach((linha, indice) => {
    const slot = cria("div", "slot");

    const cab = cria("div", "slot-cab");
    cab.appendChild(cria("span", "slot-n", `Dupla ${indice + 1}`));
    const parte = document.createElement("input");
    parte.type = "text";
    parte.placeholder = "Parte (opcional)";
    parte.value = linha.parte || "";
    parte.id = `slot-parte-${indice}`;
    parte.setAttribute("list", "partes");
    parte.oninput = () => { linha.parte = parte.value; };
    cab.appendChild(parte);
    const outra = cria("button", "x", "↻");
    outra.title = "Outra sugestão para esta dupla";
    outra.onclick = () => resugerir(indice);
    cab.appendChild(outra);
    const tirar = cria("button", "x", "×");
    tirar.title = "Tirar esta dupla";
    tirar.onclick = () => { rascunho.linhas.splice(indice, 1); desenharRascunho(); };
    cab.appendChild(tirar);
    slot.appendChild(cab);

    const row = cria("div", "row");
    for (const [campo, rotulo] of [["principalId", "Principal"], ["ajudanteId", "Ajudante"]]) {
      const grupo = cria("div", "field");
      const lb = cria("label", null, rotulo);
      lb.setAttribute("for", `slot-${campo}-${indice}`);
      grupo.appendChild(lb);
      grupo.appendChild(selectDaLinha(campo, linha, indice));
      row.appendChild(grupo);
    }
    slot.appendChild(row);

    const flags = cria("div", "flags");
    avaliar({
      irmas: estado.irmas,
      designacoes: estado.designacoes,
      principalId: linha.principalId,
      ajudanteId: linha.ajudanteId,
      data: rascunho.data,
      bloqueadas: contexto(indice).bloqueadas,
    }).forEach((a) => flags.appendChild(cria("span", `chip ${a.tipo}`, a.texto)));
    slot.appendChild(flags);

    box.appendChild(slot);
  });
}

async function confirmarSemana() {
  if (!rascunho?.linhas.length) return;
  const usadas = new Set();
  for (const [i, l] of rascunho.linhas.entries()) {
    if (!l.principalId || !l.ajudanteId) return avisar(`A dupla ${i + 1} está incompleta.`);
    if (l.principalId === l.ajudanteId) return avisar(`A dupla ${i + 1} tem a mesma irmã nos dois papéis.`);
    if (usadas.has(l.principalId) || usadas.has(l.ajudanteId)) {
      return avisar("Uma irmã está em duas duplas da mesma noite. Ajuste antes de confirmar.");
    }
    usadas.add(l.principalId);
    usadas.add(l.ajudanteId);
  }
  const { data, linhas } = rascunho;
  await executar(el("b-confirmar"), async () => {
    await store.criarDesignacoes(linhas.map((l) => ({ ...l, data })));
    rascunho = null;
  });
}

/* ---------- telas ---------- */

function desenharFila() {
  const lista = el("lista-fila");
  limpar(lista);
  const c = ciclo(estado.irmas, estado.designacoes);
  el("ciclo-n").textContent = c.total ? `${c.feitas}/${c.total}` : "—";
  el("ciclo-txt").textContent = !c.total
    ? "cadastre as irmãs para começar"
    : c.faltam.length
      ? `irmãs já designadas nesta volta · faltam ${c.faltam.length}`
      : "volta completa — a próxima parte recomeça o rodízio";
  el("ciclo-bar").style.width = `${c.total ? Math.round((c.feitas / c.total) * 100) : 0}%`;

  const ordem = fila(estado.irmas, estado.designacoes);
  if (!ordem.length) {
    lista.appendChild(cria("li", "vazio", "Nenhuma irmã ativa."));
    return;
  }
  ordem.forEach((i, idx) => {
    const li = cria("li", c.faltam.includes(i.id) ? "pendente" : null);
    li.appendChild(cria("span", "pos", `${idx + 1}º`));
    const nm = cria("span", "nome", i.nome);
    if (i.soAjudante) {
      const chip = cria("span", "chip neutral", "só ajudante");
      chip.style.marginLeft = "6px";
      nm.appendChild(chip);
    }
    li.appendChild(nm);
    const u = ultimaParte(estado.designacoes, i.id);
    li.appendChild(cria("span", "quando", u ? `${brDia(u.data)} · ${u.papel === "principal" ? "princ." : "ajud."}` : "nunca fez"));
    lista.appendChild(li);
  });
}

function desenharDesignacoes() {
  const box = el("lista-desig");
  limpar(box);
  const mes = el("f-mes").value;
  const todas = el("b-todos").dataset.on === "1";
  let lista = estado.designacoes.slice().sort((a, b) => (a.data < b.data ? 1 : -1));
  if (!todas && mes) lista = lista.filter((d) => mesDe(d.data) === mes);
  if (!lista.length) {
    box.appendChild(cria("p", "empty", todas ? "Nenhuma designação ainda." : "Nada neste mês. Use “Preencher” para montar."));
    return;
  }
  let dia = null;
  for (const d of lista) {
    if (d.data !== dia) {
      dia = d.data;
      box.appendChild(cria("div", "dia", brCompleto(d.data)));
    }
    const item = cria("div", "item");
    const corpo = cria("div", "corpo");
    const dupla = cria("div", "dupla");
    dupla.appendChild(cria("strong", null, nome(d.principalId)));
    dupla.appendChild(cria("span", "papel", " principal · "));
    dupla.appendChild(cria("strong", null, nome(d.ajudanteId)));
    dupla.appendChild(cria("span", "papel", " ajudante"));
    corpo.appendChild(dupla);
    if (d.parte) corpo.appendChild(cria("div", "parte", d.parte));

    const flags = cria("div", "flags");
    const repetida = estado.designacoes.some(
      (o) => o.id !== d.id && o.principalId === d.principalId && o.ajudanteId === d.ajudanteId,
    );
    if (repetida) flags.appendChild(cria("span", "chip aviso", "dupla repetida"));
    if (porId(estado.irmas, d.principalId)?.soAjudante) {
      flags.appendChild(cria("span", "chip aviso", "principal marcada como só ajudante"));
    }
    corpo.appendChild(flags);
    item.appendChild(corpo);

    const apagar = cria("button", "x", "×");
    apagar.title = "Remover designação";
    apagar.onclick = () => executar(apagar, () => store.apagarDesignacao(d.id));
    item.appendChild(apagar);
    box.appendChild(item);
  }
}

function desenharIrmas() {
  const t = el("corpo-irmas");
  limpar(t);
  const thead = document.createElement("thead");
  const tr = document.createElement("tr");
  for (const [rotulo, numerico] of [
    ["Irmã", 0], ["Partes", 1], ["Última", 0], ["Parcerias restantes", 1],
    ["Só ajudante", 0], ["Ativa", 0], ["", 0],
  ]) {
    tr.appendChild(cria("th", numerico ? "num" : null, rotulo));
  }
  thead.appendChild(tr);
  t.appendChild(thead);

  const tb = document.createElement("tbody");
  const lista = estado.irmas.slice().sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  if (!lista.length) {
    const linha = document.createElement("tr");
    const td = cria("td", "empty", "Nenhuma irmã cadastrada ainda.");
    td.colSpan = 7;
    linha.appendChild(td);
    tb.appendChild(linha);
    t.appendChild(tb);
    return;
  }
  for (const i of lista) {
    const r = document.createElement("tr");
    if (i.ativa === false) r.className = "inativa";
    r.appendChild(cria("td", null, i.nome));
    r.appendChild(cria("td", "num", String(partesDe(estado.designacoes, i.id).length)));
    const u = ultimaParte(estado.designacoes, i.id);
    r.appendChild(cria("td", null, u ? `${brDia(u.data)} · ${u.papel}` : "—"));
    r.appendChild(cria("td", "num", String(parceriasRestantes(estado.irmas, estado.designacoes, i.id))));

    for (const [campo, valor] of [["soAjudante", i.soAjudante === true], ["ativa", i.ativa !== false]]) {
      const td = document.createElement("td");
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = valor;
      cb.style.width = "auto";
      cb.id = `cb-${campo}-${i.id}`;
      cb.onchange = () => executar(null, () => store.alterarIrma(i.id, { [campo]: cb.checked }));
      td.appendChild(cb);
      r.appendChild(td);
    }

    const tdx = document.createElement("td");
    const apagar = cria("button", "x", "×");
    apagar.title = "Excluir do cadastro";
    apagar.onclick = () => executar(apagar, () => store.apagarIrma(i.id));
    tdx.appendChild(apagar);
    r.appendChild(tdx);
    tb.appendChild(r);
  }
  t.appendChild(tb);
}

function desenharMatriz() {
  const sel = el("f-irma");
  const anterior = sel.value;
  limpar(sel);
  ativas(estado.irmas)
    .slice()
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .forEach((i) => sel.appendChild(new Option(i.nome, i.id)));
  if (anterior && porId(estado.irmas, anterior)) sel.value = anterior;

  const t = el("corpo-matriz");
  limpar(t);
  const eu = porId(estado.irmas, sel.value);
  if (!eu) {
    const tb = document.createElement("tbody");
    const r = document.createElement("tr");
    r.appendChild(cria("td", "empty", "Cadastre as irmãs primeiro."));
    tb.appendChild(r);
    t.appendChild(tb);
    return;
  }
  const thead = document.createElement("thead");
  const tr = document.createElement("tr");
  for (const h of [`${eu.nome.split(" ")[0]} e…`, "ela como principal", "ela como ajudante", "quando"]) {
    tr.appendChild(cria("th", null, h));
  }
  thead.appendChild(tr);
  t.appendChild(thead);

  const tb = document.createElement("tbody");
  ativas(estado.irmas)
    .filter((o) => o.id !== eu.id)
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .forEach((o) => {
      const r = document.createElement("tr");
      r.appendChild(cria("td", null, o.nome));
      const comoPrincipal = eu.soAjudante ? null : parFeito(estado.designacoes, eu.id, o.id);
      const comoAjudante = o.soAjudante ? null : parFeito(estado.designacoes, o.id, eu.id);
      for (const v of [comoPrincipal, comoAjudante]) {
        const td = document.createElement("td");
        td.appendChild(v === null ? cria("span", "vazio", "n/a") : v ? cria("span", "marca", "✓") : cria("span", "vazio", "—"));
        r.appendChild(td);
      }
      const quando = [dataDoPar(estado.designacoes, eu.id, o.id), dataDoPar(estado.designacoes, o.id, eu.id)]
        .filter(Boolean)
        .map(brDia)
        .join(" · ");
      r.appendChild(cria("td", "vazio", quando || "—"));
      tb.appendChild(r);
    });
  t.appendChild(tb);
}

function textoMensagem(d, id) {
  return (estado.config.template || store.TEMPLATE_PADRAO)
    .replaceAll("{saudacao}", el("f-saudacao").value)
    .replaceAll("{nome}", nome(id))
    .replaceAll("{papel}", d.principalId === id ? "principal" : "ajudante")
    .replaceAll("{dupla}", nome(d.principalId === id ? d.ajudanteId : d.principalId))
    .replaceAll("{parte}", d.parte || "");
}

function desenharMensagens() {
  if (document.activeElement !== el("f-template")) {
    el("f-template").value = estado.config.template || store.TEMPLATE_PADRAO;
  }
  const box = el("lista-msg");
  limpar(box);
  const mes = el("f-mes-msg").value;
  const lista = estado.designacoes
    .filter((d) => mesDe(d.data) === mes)
    .sort((a, b) => (a.data < b.data ? -1 : 1));
  if (!lista.length) {
    box.appendChild(cria("p", "empty", "Nenhuma designação neste mês."));
    return;
  }
  for (const d of lista) {
    for (const id of [d.principalId, d.ajudanteId]) {
      const c = cria("div", "msg");
      const cab = cria("div", "cab");
      const esq = cria("div");
      esq.appendChild(cria("strong", null, nome(id)));
      esq.appendChild(cria("span", "papel", ` · ${d.principalId === id ? "principal" : "ajudante"} · ${brDia(d.data)}`));
      cab.appendChild(esq);
      const copiar = cria("button", "btn ghost tiny", "Copiar");
      copiar.onclick = async () => {
        try {
          await navigator.clipboard.writeText(textoMensagem(d, id));
          copiar.textContent = "Copiado";
        } catch {
          copiar.textContent = "selecione e copie";
        }
        setTimeout(() => { copiar.textContent = "Copiar"; }, 1500);
      };
      cab.appendChild(copiar);
      c.appendChild(cab);
      c.appendChild(cria("div", "texto", textoMensagem(d, id)));
      box.appendChild(c);
    }
  }
}

function desenhar() {
  el("stat").textContent = `${ativas(estado.irmas).length} irmãs ativas`;
  desenharFila();
  desenharRascunho();
  desenharDesignacoes();
  desenharIrmas();
  desenharMatriz();
  desenharMensagens();
}

/* ---------- exportar ---------- */

function exportarCsv() {
  const aspas = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const linhas = [["data", "parte", "principal", "ajudante"].join(";")];
  for (const d of estado.designacoes.slice().sort((a, b) => (a.data < b.data ? -1 : 1))) {
    linhas.push([d.data, d.parte, nome(d.principalId), nome(d.ajudanteId)].map(aspas).join(";"));
  }
  linhas.push("");
  linhas.push(["irma", "ativa", "so ajudante"].join(";"));
  for (const i of estado.irmas) {
    linhas.push([i.nome, i.ativa ? "sim" : "não", i.soAjudante ? "sim" : "não"].map(aspas).join(";"));
  }
  // BOM para o Excel abrir os acentos certo.
  const blob = new Blob(["﻿" + linhas.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `escala-vm-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/* ---------- eventos ---------- */

function proximaQuarta() {
  const d = new Date();
  d.setDate(d.getDate() + (((3 - d.getDay() + 7) % 7) || 7));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function ligar() {
  const abas = [...document.querySelectorAll(".tabs button")];
  for (const b of abas) {
    b.onclick = () => {
      for (const o of abas) o.setAttribute("aria-selected", String(o === b));
      for (const t of ["escala", "irmas", "duplas", "mensagens"]) {
        el(`tab-${t}`).hidden = t !== b.dataset.tab;
      }
    };
  }

  const quarta = proximaQuarta();
  el("f-data").value = quarta;
  el("f-mes").value = quarta.slice(0, 7);
  el("f-mes-msg").value = quarta.slice(0, 7);

  el("f-data").onchange = () => {
    if (rascunho) {
      rascunho.data = el("f-data").value;
      desenharRascunho();
    }
    el("f-mes").value = (el("f-data").value || "").slice(0, 7);
    desenharDesignacoes();
  };
  el("f-mes").onchange = () => {
    el("b-todos").dataset.on = "0";
    el("b-todos").textContent = "Ver todas";
    desenharDesignacoes();
  };
  el("f-mes-msg").onchange = desenharMensagens;
  el("f-saudacao").onchange = desenharMensagens;
  el("f-irma").onchange = desenharMatriz;

  el("b-todos").onclick = () => {
    const ligado = el("b-todos").dataset.on === "1";
    el("b-todos").dataset.on = ligado ? "0" : "1";
    el("b-todos").textContent = ligado ? "Ver todas" : "Ver só o mês";
    desenharDesignacoes();
  };

  el("b-montar").onclick = () => {
    if (!el("f-data").value) return avisar("Escolha a data da reunião.");
    if (ativas(estado.irmas).length < 2) return avisar("Cadastre pelo menos duas irmãs ativas.");
    const n = Math.max(1, Math.min(8, parseInt(el("f-qtd").value, 10) || 1));
    el("f-qtd").value = n;
    avisar("");
    montarSemana(n);
  };
  el("b-mais").onclick = () => {
    if (!rascunho) return;
    const s = sugestao(-1);
    if (!s) return avisar("Não há irmãs livres suficientes para mais uma dupla nesta noite.");
    rascunho.linhas.push({ parte: "", principalId: s.principalId, ajudanteId: s.ajudanteId });
    el("f-qtd").value = rascunho.linhas.length;
    desenharRascunho();
  };
  el("b-limpar").onclick = () => { rascunho = null; desenharRascunho(); };
  el("b-confirmar").onclick = confirmarSemana;

  el("b-nomes").onclick = () => {
    const nomes = el("f-nomes").value.split("\n").map((s) => s.trim()).filter(Boolean);
    if (!nomes.length) return;
    executar(el("b-nomes"), async () => {
      await store.criarIrmas(nomes);
      el("f-nomes").value = "";
    });
  };

  el("b-salvar-modelo").onclick = () => {
    executar(el("b-salvar-modelo"), () => store.salvarTemplate(el("f-template").value));
  };

  el("b-exportar").onclick = exportarCsv;
  el("b-sair").onclick = () => store.sair();

  el("form-login").onsubmit = async (e) => {
    e.preventDefault();
    const erro = el("l-erro");
    erro.hidden = true;
    el("b-entrar").disabled = true;
    try {
      await store.entrar(el("l-email").value, el("l-senha").value);
    } catch (falha) {
      erro.textContent = falha.message;
      erro.hidden = false;
    } finally {
      el("b-entrar").disabled = false;
    }
  };
}

async function mostrar(sessao) {
  el("tela-login").hidden = !!sessao;
  el("tela-app").hidden = !sessao;
  if (!sessao) return;
  try {
    estado = await store.carregarTudo();
    desenhar();
  } catch (erro) {
    avisar(erro.message);
  }
}

ligar();
store.aoMudarSessao(mostrar);
mostrar(await store.sessaoAtual());
