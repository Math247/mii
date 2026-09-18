/**
 * Testes das regras. Sem framework nem dependência: `node --test`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  fila,
  ultimaParte,
  parFeito,
  ciclo,
  sugerir,
  avaliar,
  parceriasRestantes,
} from "./regras.js";

const irmas = [
  { id: "ana", nome: "Ana", ativa: true, soAjudante: false },
  { id: "bia", nome: "Bia", ativa: true, soAjudante: false },
  { id: "cris", nome: "Cris", ativa: true, soAjudante: false },
  { id: "dani", nome: "Dani", ativa: true, soAjudante: true },
];

const d = (id, data, p, a) => ({ id, data, parte: "", principalId: p, ajudanteId: a });

test("fila põe quem nunca fez parte na frente", () => {
  const hist = [d("1", "2026-09-02", "ana", "bia")];
  const ordem = fila(irmas, hist).map((i) => i.id);
  assert.deepEqual(ordem.slice(0, 2), ["cris", "dani"]); // nunca fizeram, desempate por nome
  assert.deepEqual(ordem.slice(2), ["ana", "bia"]);
});

test("ultimaParte devolve a data e o papel mais recentes", () => {
  const hist = [d("1", "2026-08-05", "ana", "bia"), d("2", "2026-09-02", "bia", "ana")];
  assert.deepEqual(ultimaParte(hist, "ana"), { data: "2026-09-02", papel: "ajudante" });
  assert.deepEqual(ultimaParte(hist, "cris"), null);
});

test("o par é direcionado: Ana→Bia não marca Bia→Ana", () => {
  const hist = [d("1", "2026-08-05", "ana", "bia")];
  assert.equal(parFeito(hist, "ana", "bia"), true);
  assert.equal(parFeito(hist, "bia", "ana"), false);
});

test("a sugestão nunca repete um par já feito na mesma direção", () => {
  const hist = [d("1", "2026-08-05", "ana", "bia")];
  const s = sugerir({ irmas, designacoes: hist, data: "2026-09-02" });
  assert.ok(s);
  assert.equal(parFeito(hist, s.principalId, s.ajudanteId), false);
});

test("quem só faz ajudante nunca é sugerida como principal", () => {
  // Só Dani e Cris estão livres; Dani é só-ajudante, então a principal tem que ser Cris.
  const hist = [d("1", "2026-09-02", "ana", "bia")];
  const s = sugerir({
    irmas,
    designacoes: hist,
    data: "2026-09-09",
    bloqueadas: ["ana", "bia"],
  });
  assert.deepEqual(s, { principalId: "cris", ajudanteId: "dani" });
});

test("sem nenhuma principal possível, a sugestão devolve null em vez de inventar", () => {
  const so = [{ id: "dani", nome: "Dani", ativa: true, soAjudante: true },
              { id: "eva", nome: "Eva", ativa: true, soAjudante: true }];
  assert.equal(sugerir({ irmas: so, designacoes: [], data: "2026-09-09" }), null);
});

test("a sugestão alterna o papel quando sobra escolha", () => {
  // Ana e Bia já fizeram; Ana foi principal, Bia ajudante. Na próxima, Bia deve
  // aparecer como principal antes de Ana.
  const hist = [d("1", "2026-08-05", "ana", "bia")];
  const s = sugerir({ irmas, designacoes: hist, data: "2026-09-02", bloqueadas: ["cris", "dani"] });
  assert.deepEqual(s, { principalId: "bia", ajudanteId: "ana" });
});

test("ninguém é sugerida duas vezes na mesma noite", () => {
  const hist = [d("1", "2026-09-02", "ana", "bia")];
  const s = sugerir({ irmas, designacoes: hist, data: "2026-09-02" });
  assert.ok(s);
  assert.ok(!["ana", "bia"].includes(s.principalId));
  assert.ok(!["ana", "bia"].includes(s.ajudanteId));
});

test("pares do rascunho contam como feitos", () => {
  const s = sugerir({
    irmas,
    designacoes: [],
    data: "2026-09-02",
    paresExtras: [["ana", "bia"]],
  });
  assert.ok(s);
  assert.ok(!(s.principalId === "ana" && s.ajudanteId === "bia"));
});

test("sem combinação inédita, ainda sugere — e o aviso denuncia a repetição", () => {
  // Duas irmãs só, com as duas direções já usadas: qualquer escolha repete.
  const duas = irmas.slice(0, 2);
  const hist = [d("1", "2026-08-05", "ana", "bia"), d("2", "2026-08-12", "bia", "ana")];
  const s = sugerir({ irmas: duas, designacoes: hist, data: "2026-09-02" });
  assert.ok(s, "deve sugerir mesmo no beco sem saída");
  const avisos = avaliar({
    irmas: duas,
    designacoes: hist,
    principalId: s.principalId,
    ajudanteId: s.ajudanteId,
    data: "2026-09-02",
  });
  assert.ok(avisos.some((a) => a.texto.startsWith("já fizeram essa dupla")));
});

test("o ciclo conta a volta atual e quem ainda falta nela", () => {
  // Volta 1 completa (as 4), volta 2 começou com Ana e Bia.
  const hist = [
    d("1", "2026-08-05", "ana", "bia"),
    d("2", "2026-08-12", "cris", "dani"),
    d("3", "2026-08-19", "bia", "ana"),
  ];
  const c = ciclo(irmas, hist);
  assert.equal(c.total, 4);
  assert.equal(c.feitas, 2);
  assert.deepEqual(c.faltam.sort(), ["cris", "dani"]);
});

test("irmã inativa sai da fila e do ciclo sem apagar o histórico", () => {
  const comInativa = irmas.map((i) => (i.id === "dani" ? { ...i, ativa: false } : i));
  const hist = [d("1", "2026-08-05", "cris", "dani")];
  assert.ok(!fila(comInativa, hist).some((i) => i.id === "dani"));
  assert.equal(ciclo(comInativa, hist).total, 3);
  assert.equal(parFeito(hist, "cris", "dani"), true);
});

test("parceriasRestantes ignora as direções impossíveis de quem só faz ajudante", () => {
  // Dani (só ajudante) só pode ser ajudante das outras 3 → 3 parcerias possíveis.
  assert.equal(parceriasRestantes(irmas, [], "dani"), 3);
  // Ana pode ser principal das outras 3 e ajudante de Bia e Cris (não de Dani) → 5.
  assert.equal(parceriasRestantes(irmas, [], "ana"), 5);
});
