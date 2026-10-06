import { useCallback, useEffect, useState } from "react";
import {
  atribuirTerritorio,
  buscarRodada,
  type DiaDoCampo,
  type Dirigente,
  type EstadoDaRodada,
  type FotosExistentes,
  listarDiasDoCampo,
  listarDirigentes,
  listarFotos,
  listarTerritorios,
  type Territorio,
} from "../api/cliente";
import { hojeLocal } from "../ausencias";

export const DIAS = [
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
  "Domingo",
];

export const AVISOS: Record<string, string> = {
  ja_feito: "Este território já foi feito nesta rodada.",
  com_outro: "Este território está em mãos em outro dia.",
  fora_da_ordem: "Este não é o território proposto pela rodada.",
};

/**
 * Quem ficou sem território e precisa de um novo. O território é do dia: o
 * dirigente só vem preenchido em dados antigos, de antes dessa regra.
 */
export type Precisa = { dirigente_id: number | null; dia_da_semana: number };

/**
 * O estado da rodada e as ações que as telas da aba Território repartem:
 * a Rodada (visão geral, Terminou) e os Lançamentos (registrar feito, dar
 * um território). Carrega tudo de uma vez, e cada tela recarrega depois de
 * agir.
 */
export function useRodada() {
  const [territorios, setTerritorios] = useState<Territorio[]>([]);
  const [dirigentes, setDirigentes] = useState<Dirigente[]>([]);
  const [dias, setDias] = useState<DiaDoCampo[]>([]);
  const [rodada, setRodada] = useState<EstadoDaRodada | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [recado, setRecado] = useState<string | null>(null);
  const [precisam, setPrecisam] = useState<Precisa[]>([]);
  const [fotos, setFotos] = useState<FotosExistentes>({
    geral: false,
    territorios: [],
  });

  const carregar = useCallback(async () => {
    try {
      const [t, d, di, r] = await Promise.all([
        listarTerritorios(),
        listarDirigentes(),
        listarDiasDoCampo(),
        buscarRodada(),
      ]);
      setTerritorios(t.filter((x) => x.ativo));
      setDirigentes(d.filter((x) => x.dirigente));
      setDias(di);
      setRodada(r);
    } catch {
      setErro("Não foi possível carregar a rodada.");
    }
    // As fotos são um complemento: se não carregarem, a rodada segue.
    try {
      setFotos(await listarFotos());
    } catch {
      setFotos({ geral: false, territorios: [] });
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const nomeDe = (id: number) => dirigentes.find((d) => d.id === id)?.nome ?? "—";
  // Quem tem um território em mãos: o dirigente, ou o dia (a terça tem
  // dois dirigentes que usam o mesmo território).
  const titularDe = (id: number | null, dia: number) => {
    if (id !== null) return nomeDe(id);
    const nomes = (dias.find((d) => d.dia_da_semana === dia)?.dirigentes ?? []).map(
      nomeDe,
    );
    return `${DIAS[dia - 1]}${nomes.length ? ` (${nomes.join(" e ")})` : ""}`;
  };
  const numeroDe = (id: number) => territorios.find((t) => t.id === id)?.numero ?? "?";

  const feitos = new Map((rodada?.feitos ?? []).map((f) => [f.territorio_id, f]));
  const emMaos = rodada?.atribuicoes ?? [];

  function depoisDeRegistrar(r: {
    rodada_encerrada: boolean;
    precisam_de_territorio: Precisa[];
  }) {
    setErro(null);
    setRecado(
      r.rodada_encerrada
        ? "Registrado. A rodada está completa: a próxima começa no próximo registro."
        : "Registrado.",
    );
    setPrecisam(r.precisam_de_territorio);
    void carregar();
  }

  async function darTerritorio(p: Precisa, territorioId: number) {
    setErro(null);
    try {
      const r = await atribuirTerritorio({
        dia_da_semana: p.dia_da_semana,
        territorio_id: territorioId,
        data: hojeLocal(),
      });
      setRecado(
        `Território ${numeroDe(territorioId)} dado a ${titularDe(p.dirigente_id, p.dia_da_semana)}.${
          r.avisos.length
            ? ` Atenção: ${r.avisos.map((a) => AVISOS[a] ?? a).join(" ")}`
            : ""
        }`,
      );
      setPrecisam((atuais) => atuais.filter((x) => x !== p));
      await carregar();
    } catch {
      setErro("Não foi possível dar o território.");
    }
  }

  return {
    territorios,
    dirigentes,
    dias,
    rodada,
    fotos,
    erro,
    recado,
    setErro,
    setRecado,
    precisam,
    setPrecisam,
    carregar,
    nomeDe,
    titularDe,
    numeroDe,
    feitos,
    emMaos,
    depoisDeRegistrar,
    darTerritorio,
  };
}
