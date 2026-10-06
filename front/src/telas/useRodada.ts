import { useCallback, useEffect, useState } from "react";
import {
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
  fora_da_ordem:
    "O Mii proporia outro território para este dia, pela ordem da rodada e pelas preferências.",
};

/**
 * O estado da rodada que a tela Território reparte entre os seus cartões (a
 * semana do campo, a mensagem de segunda, o registro de um território feito).
 * Carrega tudo de uma vez, e cada cartão recarrega depois de agir.
 */
export function useRodada() {
  const [territorios, setTerritorios] = useState<Territorio[]>([]);
  // Com os fora de uso: a mensagem de segunda ainda precisa do número de um
  // território que saiu de uso com o dia em mãos.
  const [todosOsTerritorios, setTodosOsTerritorios] = useState<Territorio[]>([]);
  const [dirigentes, setDirigentes] = useState<Dirigente[]>([]);
  const [dias, setDias] = useState<DiaDoCampo[]>([]);
  const [rodada, setRodada] = useState<EstadoDaRodada | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [recado, setRecado] = useState<string | null>(null);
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
      setTodosOsTerritorios(t);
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
  const numeroDe = (id: number) => territorios.find((t) => t.id === id)?.numero ?? "?";
  // Quem tem um território em mãos: o dirigente (dados antigos) ou o dia, com os
  // dirigentes fixos dele (a terça tem dois que usam o mesmo território).
  const titularDe = (id: number | null, dia: number) => {
    if (id !== null) return nomeDe(id);
    const nomes = (dias.find((d) => d.dia_da_semana === dia)?.dirigentes ?? []).map(
      nomeDe,
    );
    return `${DIAS[dia - 1]}${nomes.length ? ` (${nomes.join(" e ")})` : ""}`;
  };

  const feitos = new Map((rodada?.feitos ?? []).map((f) => [f.territorio_id, f]));
  const emMaos = rodada?.atribuicoes ?? [];

  function depoisDeRegistrar(r: { rodada_encerrada: boolean }) {
    setErro(null);
    setRecado(
      r.rodada_encerrada
        ? "Registrado. A rodada está completa: a próxima começa no próximo registro."
        : "Registrado. Use Preencher na semana do campo para propor o território dos dias que ficaram vazios.",
    );
    void carregar();
  }

  return {
    territorios,
    todosOsTerritorios,
    dirigentes,
    dias,
    rodada,
    fotos,
    erro,
    recado,
    setErro,
    setRecado,
    carregar,
    nomeDe,
    numeroDe,
    titularDe,
    feitos,
    emMaos,
    depoisDeRegistrar,
  };
}
