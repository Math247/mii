import { useId, useState } from "react";
import {
  apagarFoto,
  type DestinoDaFoto,
  enviarFoto,
  FalhaNaApi,
  TAMANHO_MAXIMO_DA_FOTO,
  TIPOS_DE_FOTO,
  urlDaFoto,
} from "../api/cliente";
import botoes from "../estilos/botoes.module.css";
import campos from "../estilos/formulario.module.css";
import telas from "../telas/telas.module.css";
import { LinkDaFoto } from "./LinkDaFoto";

/**
 * A foto de um território (ou o mapa geral): mostra a miniatura, que abre a
 * imagem inteira noutra aba, e deixa enviar uma nova ou tirar a que existe.
 *
 * O arquivo é conferido aqui (tipo e tamanho) só para avisar cedo; quem
 * decide é o servidor, que olha os bytes.
 */
export function CampoDeFoto({
  destino,
  rotulo,
  existe,
  podeAlterar,
  aoMudar,
}: {
  destino: DestinoDaFoto;
  rotulo: string;
  existe: boolean;
  podeAlterar: boolean;
  aoMudar: () => void;
}) {
  const id = useId();
  const [erro, setErro] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  const [enviando, setEnviando] = useState(false);

  async function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    setErro(null);
    if (!TIPOS_DE_FOTO.includes(arquivo.type)) {
      setErro("Use uma foto JPEG, PNG ou WebP.");
      return;
    }
    if (arquivo.size > TAMANHO_MAXIMO_DA_FOTO) {
      setErro("A foto passa de 3 MB. Reduza antes de enviar.");
      return;
    }
    setEnviando(true);
    try {
      await enviarFoto(destino, arquivo);
      setVersao((v) => v + 1);
      aoMudar();
    } catch (falha) {
      setErro(
        falha instanceof FalhaNaApi && falha.motivo === "sem_permissao"
          ? "Esta conta não pode enviar fotos."
          : "Não foi possível enviar a foto.",
      );
    } finally {
      setEnviando(false);
    }
  }

  async function tirar() {
    setErro(null);
    try {
      await apagarFoto(destino);
      aoMudar();
    } catch {
      setErro("Não foi possível tirar a foto.");
    }
  }

  return (
    <div className={campos.grupo}>
      <span className={campos.rotulo}>{rotulo}</span>
      {existe ? (
        <LinkDaFoto destino={destino} titulo={rotulo}>
          <img
            className={telas.miniatura}
            src={urlDaFoto(destino, versao)}
            alt={`${rotulo} (abre em tela cheia)`}
          />
        </LinkDaFoto>
      ) : (
        <p className={campos.apoio}>Sem foto.</p>
      )}
      {podeAlterar && (
        <div className={botoes.acoes}>
          <label className={`${botoes.botao} ${botoes.secundario}`} htmlFor={id}>
            {enviando ? "Enviando…" : existe ? "Trocar a foto" : "Enviar foto"}
          </label>
          <input
            id={id}
            type="file"
            accept={TIPOS_DE_FOTO.join(",")}
            className={telas.soLeitor}
            onChange={(e) => {
              void escolher(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          {existe && (
            <button
              type="button"
              className={`${botoes.botao} ${botoes.secundario}`}
              onClick={() => void tirar()}
            >
              Tirar a foto
            </button>
          )}
        </div>
      )}
      {erro !== null && (
        <p role="alert" className={campos.erro}>
          {erro}
        </p>
      )}
    </div>
  );
}
