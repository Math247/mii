import { useCallback, useEffect, useState } from "react";
import {
  buscarCampo,
  type DiaDoCampo,
  type Dirigente,
  type EstadoDoCampo,
  type FotosExistentes,
  listarDiasDoCampo,
  listarDirigentes,
  listarFotos,
  listarSaidas,
  listarTerritorios,
  type Saida,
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
  com_outro: "Este território está em mãos em outra saída.",
  fora_do_grupo:
    "Esta saída não usa este território, pelo que foi cadastrado para ela.",
  fora_da_ordem:
    "O Mii proporia outro território para esta saída: o feito há mais tempo entre os que ela aceita.",
};

/**
 * O estado do campo que a tela Território reparte entre os seus cartões (a
 * semana do campo, a mensagem de segunda, o registro de um território feito, a
 * fila). Carrega tudo de uma vez, e cada cartão recarrega depois de agir.
 */
export function useCampo() {
  const [territorios, setTerritorios] = useState<Territorio[]>([]);
  // Com os fora de uso: a mensagem de segunda ainda precisa do número de um
  // território que saiu de uso com o dia em mãos.
  const [todosOsTerritorios, setTodosOsTerritorios] = useState<Territorio[]>([]);
  const [dirigentes, setDirigentes] = useState<Dirigente[]>([]);
  const [dias, setDias] = useState<DiaDoCampo[]>([]);
  const [saidas, setSaidas] = useState<Saida[]>([]);
  const [campo, setCampo] = useState<EstadoDoCampo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [recado, setRecado] = useState<string | null>(null);
  const [fotos, setFotos] = useState<FotosExistentes>({
    geral: false,
    territorios: [],
  });

  const carregar = useCallback(async () => {
    try {
      const [t, d, di, sa, c] = await Promise.all([
        listarTerritorios(),
        listarDirigentes(),
        listarDiasDoCampo(),
        listarSaidas(),
        buscarCampo(),
      ]);
      setTerritorios(t.filter((x) => x.ativo));
      setTodosOsTerritorios(t);
      setDirigentes(d.filter((x) => x.dirigente));
      setDias(di);
      setSaidas(sa);
      setCampo(c);
    } catch {
      setErro("Não foi possível carregar o campo.");
    }
    // As fotos são um complemento: se não carregarem, o campo segue.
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

  const emMaos = campo?.atribuicoes ?? [];

  function depoisDeRegistrar() {
    setErro(null);
    setRecado(
      "Registrado. Use Preencher na semana do campo para propor o território das saídas que ficaram vazias.",
    );
    void carregar();
  }

  return {
    territorios,
    todosOsTerritorios,
    dirigentes,
    dias,
    saidas,
    campo,
    fotos,
    erro,
    recado,
    setErro,
    setRecado,
    carregar,
    nomeDe,
    numeroDe,
    titularDe,
    emMaos,
    depoisDeRegistrar,
  };
}
