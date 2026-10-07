import { useCallback, useEffect, useState } from "react";
import { buscarEscala, type DaEscala } from "../api/cliente";
import { somarDias } from "../eventos";

/**
 * A escala do campo de uma semana (da segunda ao domingo, e da seguinte): quem dirige e a casa
 * de cada lugar. Sem a escala (ainda carregando, ou se falhou) a tela segue com
 * os dirigentes fixos do dia: a escala só acrescenta, e nunca trava.
 */
export function useEscala(segunda: string) {
  const [escala, setEscala] = useState<DaEscala[]>([]);
  // Se a semana é a da visita do superintendente (marcada em Eventos), e se a seguinte é.
  const [semanaDeVisita, setSemanaDeVisita] = useState(false);
  const [proximaDeVisita, setProximaDeVisita] = useState(false);
  // A semana cuja escala já chegou: `pronta` é falso entre trocar de semana e a resposta.
  const [carregada, setCarregada] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      // Duas semanas: a mostrada e a seguinte, para saber se a seguinte é a da visita.
      const calendario = await buscarEscala(segunda, somarDias(segunda, 13));
      const visitas = calendario.semanas_de_visita ?? [];
      setEscala(calendario.escala ?? []);
      setSemanaDeVisita(visitas.includes(segunda));
      setProximaDeVisita(visitas.includes(somarDias(segunda, 7)));
    } catch {
      setEscala([]);
      setSemanaDeVisita(false);
      setProximaDeVisita(false);
    }
    setCarregada(segunda);
  }, [segunda]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  return {
    escala,
    semanaDeVisita,
    proximaDeVisita,
    pronta: carregada === segunda,
    recarregarEscala: carregar,
  };
}

/** A escala de um lugar na data, se o dono a montou. */
export function daEscala(escala: DaEscala[], data: string, posicao: number) {
  return escala.find((e) => e.data === data && e.posicao === posicao);
}
