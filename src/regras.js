/**
 * Regras da escala — funções puras, sem DOM e sem banco.
 *
 * Modelo de dados:
 *   irma       { id, nome, ativa, soAjudante }
 *   designacao { id, data: "AAAA-MM-DD", parte, principalId, ajudanteId }
 *
 * Nada de "quem já fez com quem" é armazenado: tudo é derivado das designações.
 * O par é DIRECIONADO — Ana principal com Bia e Bia principal com Ana são
 * designações diferentes, e as duas precisam acontecer.
 */

const DATA_MINIMA = "0000-00-00";

export function ativas(irmas) {
  return irmas.filter((i) => i.ativa !== false);
}

export function porId(irmas, id) {
  return irmas.find((i) => i.id === id) || null;
}

export function partesDe(designacoes, id) {
  return designacoes
    .filter((d) => d.principalId === id || d.ajudanteId === id)
    .sort((a, b) => (a.data < b.data ? 1 : -1));
}

/** Última parte da irmã: { data, papel } ou null se nunca fez. */
export function ultimaParte(designacoes, id) {
  const p = partesDe(designacoes, id)[0];
  if (!p) return null;
  return { data: p.data, papel: p.principalId === id ? "principal" : "ajudante" };
}

/**
 * Fila do rodízio: da parte mais antiga para a mais recente.
 * Quem nunca fez parte não tem data, então encabeça a fila sozinha — é isso que
 * faz uma irmã nova entrar no rodízio sem ninguém precisar atualizar nada.
 */
export function fila(irmas, designacoes) {
  return ativas(irmas)
    .slice()
    .sort((a, b) => {
      const ua = ultimaParte(designacoes, a.id);
      const ub = ultimaParte(designacoes, b.id);
      const da = ua ? ua.data : DATA_MINIMA;
      const db = ub ? ub.data : DATA_MINIMA;
      if (da !== db) return da < db ? -1 : 1;
      return a.nome.localeCompare(b.nome, "pt-BR");
    });
}

export function parFeito(designacoes, principalId, ajudanteId) {
  return designacoes.some(
    (d) => d.principalId === principalId && d.ajudanteId === ajudanteId,
  );
}

/** Data da última vez que esse par exato aconteceu, ou null. */
export function dataDoPar(designacoes, principalId, ajudanteId) {
  const datas = designacoes
    .filter((d) => d.principalId === principalId && d.ajudanteId === ajudanteId)
    .map((d) => d.data)
    .sort();
  return datas.length ? datas[datas.length - 1] : null;
}

/** Irmãs já designadas numa data (ninguém faz duas partes na mesma noite). */
export function ocupadasEm(designacoes, data) {
  const ocupadas = new Set();
  if (!data) return ocupadas;
  for (const d of designacoes) {
    if (d.data === data) {
      ocupadas.add(d.principalId);
      ocupadas.add(d.ajudanteId);
    }
  }
  return ocupadas;
}

/**
 * Volta atual do rodízio.
 *
 * Anda no histórico de trás para frente até cobrir todas as irmãs ativas; tudo
 * que for mais recente que esse ponto é a volta em andamento. Assim o ciclo não
 * precisa ser fechado à mão nem guardado em lugar nenhum, e quem entra ou sai
 * do cadastro é absorvido automaticamente.
 */
export function ciclo(irmas, designacoes) {
  const todas = ativas(irmas).map((i) => i.id);
  if (!todas.length) return { feitas: 0, total: 0, faltam: [] };

  const ordenadas = designacoes.slice().sort((a, b) => (a.data < b.data ? 1 : -1));
  const vistas = new Set();
  let corte = -1;
  for (let i = 0; i < ordenadas.length; i++) {
    for (const id of [ordenadas[i].principalId, ordenadas[i].ajudanteId]) {
      if (todas.includes(id)) vistas.add(id);
    }
    if (vistas.size >= todas.length) {
      corte = i;
      break;
    }
  }

  const ate = corte >= 0 ? corte : ordenadas.length;
  const feitas = new Set();
  for (let j = 0; j < ate; j++) {
    if (todas.includes(ordenadas[j].principalId)) feitas.add(ordenadas[j].principalId);
    if (todas.includes(ordenadas[j].ajudanteId)) feitas.add(ordenadas[j].ajudanteId);
  }
  return {
    feitas: feitas.size,
    total: todas.length,
    faltam: todas.filter((id) => !feitas.has(id)),
  };
}

/**
 * Sugere uma dupla para a data.
 *
 * Ordem de quem cede primeiro, decidida com o usuário:
 *   1. nunca repetir o par na mesma direção — o sistema não quebra;
 *   2. fila do rodízio — cede: pula para a próxima em vez de repetir a dupla;
 *   3. alternar principal/ajudante — preferência, sinalizada quando não dá.
 *
 * `bloqueadas` são irmãs já usadas noutra dupla da mesma noite e `paresExtras`
 * são duplas já escolhidas no rascunho, que contam como feitas.
 */
export function sugerir({ irmas, designacoes, data, bloqueadas = [], paresExtras = [] }) {
  const bloqueio = new Set(bloqueadas);
  const ocupadas = ocupadasEm(designacoes, data);

  const jaFeito = (p, a) =>
    parFeito(designacoes, p, a) || paresExtras.some(([bp, ba]) => bp === p && ba === a);

  const livres = fila(irmas, designacoes).filter(
    (i) => !ocupadas.has(i.id) && !bloqueio.has(i.id),
  );
  if (livres.length < 2) return null;

  const podemPrincipal = livres.filter((i) => !i.soAjudante);
  if (!podemPrincipal.length) return null;

  // Quem não foi principal da última vez tenta primeiro (regra 3).
  const alternam = podemPrincipal.filter((i) => {
    const u = ultimaParte(designacoes, i.id);
    return !u || u.papel !== "principal";
  });
  const ordemPrincipal = [...alternam, ...podemPrincipal.filter((i) => !alternam.includes(i))];

  for (const principal of ordemPrincipal) {
    const resto = livres.filter((i) => i.id !== principal.id);
    const ineditas = resto.filter((i) => !jaFeito(principal.id, i.id));
    if (!ineditas.length) continue; // beco sem saída: tenta outra principal (regra 2 cede)
    const alternando = ineditas.filter((i) => {
      const u = ultimaParte(designacoes, i.id);
      return !u || u.papel !== "ajudante";
    });
    return { principalId: principal.id, ajudanteId: (alternando[0] || ineditas[0]).id };
  }

  // Nenhuma combinação inédita sobrou: repete o par mais antigo, sinalizado na tela.
  const principal = ordemPrincipal[0];
  const resto = livres
    .filter((i) => i.id !== principal.id)
    .sort((a, b) => {
      const da = dataDoPar(designacoes, principal.id, a.id) || "";
      const db = dataDoPar(designacoes, principal.id, b.id) || "";
      return da < db ? -1 : 1;
    });
  return resto.length ? { principalId: principal.id, ajudanteId: resto[0].id } : null;
}

/**
 * Explica uma dupla: lista de { tipo: "ok" | "aviso", texto }.
 * O sistema nunca bloqueia uma escolha manual — ele mostra o que foi afrouxado.
 */
export function avaliar({ irmas, designacoes, principalId, ajudanteId, data, bloqueadas = [] }) {
  const avisos = [];
  if (!principalId || !ajudanteId) return avisos;

  const nome = (id) => (porId(irmas, id)?.nome || "—").split(" ")[0];
  const aviso = (texto) => avisos.push({ tipo: "aviso", texto });

  if (principalId === ajudanteId) {
    aviso("a mesma irmã nos dois papéis");
    return avisos;
  }
  if (parFeito(designacoes, principalId, ajudanteId)) {
    aviso(`já fizeram essa dupla (${dataDoPar(designacoes, principalId, ajudanteId)})`);
  }
  if (porId(irmas, principalId)?.soAjudante) {
    aviso(`${nome(principalId)} só faz ajudante`);
  }
  const up = ultimaParte(designacoes, principalId);
  const ua = ultimaParte(designacoes, ajudanteId);
  if (up?.papel === "principal") aviso(`${nome(principalId)} foi principal da última vez`);
  if (ua?.papel === "ajudante") aviso(`${nome(ajudanteId)} foi ajudante da última vez`);

  const ocupadas = ocupadasEm(designacoes, data);
  const bloqueio = new Set(bloqueadas);
  if ([principalId, ajudanteId].some((id) => ocupadas.has(id) || bloqueio.has(id))) {
    aviso("irmã repetida na mesma noite");
  }

  if (!avisos.length) avisos.push({ tipo: "ok", texto: "dupla inédita, papéis alternados" });
  return avisos;
}

/** Quantas parcerias inéditas ainda restam para a irmã, nas duas direções. */
export function parceriasRestantes(irmas, designacoes, id) {
  const eu = porId(irmas, id);
  if (!eu) return 0;
  let restantes = 0;
  for (const outra of ativas(irmas)) {
    if (outra.id === id) continue;
    if (!eu.soAjudante && !parFeito(designacoes, id, outra.id)) restantes++;
    if (!outra.soAjudante && !parFeito(designacoes, outra.id, id)) restantes++;
  }
  return restantes;
}
