import { Navigate, useLocation, useNavigate, useParams } from "react-router";
import { type DestinoDaFoto, urlDaFoto } from "../api/cliente";
import { Cabecalho } from "../componentes/Cabecalho";
import botoes from "../estilos/botoes.module.css";
import estilo from "./telas.module.css";

/** `geral` ou o número de um território; qualquer outra coisa não é foto. */
function lerDestino(texto: string | undefined): DestinoDaFoto | null {
  if (texto === "geral") return "geral";
  const n = Number(texto);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * A foto de um território (ou o mapa geral) em tela cheia, dentro do Mii.
 *
 * É uma tela do próprio app, e não o endereço da imagem aberto em outra aba:
 * no aplicativo instalado, a outra aba não tem a sessão (ver `LinkDaFoto`). A
 * imagem pode ser ampliada com o gesto de pinça do celular.
 */
export function VerFoto() {
  const { destino: texto } = useParams();
  const { state, key } = useLocation();
  const navegar = useNavigate();
  const destino = lerDestino(texto);
  if (destino === null) return <Navigate to="/" replace />;

  const titulo =
    typeof state?.titulo === "string"
      ? state.titulo
      : destino === "geral"
        ? "Mapa dos territórios"
        : "Foto do território";
  // `key` é "default" quando a tela foi aberta direto pelo endereço: não há para
  // onde voltar no histórico do Mii.
  const voltar = () => (key === "default" ? navegar("/") : navegar(-1));

  return (
    <>
      <Cabecalho titulo={titulo} />
      <div className={botoes.acoes}>
        <button
          type="button"
          className={`${botoes.botao} ${botoes.secundario}`}
          onClick={voltar}
        >
          Voltar
        </button>
      </div>
      <img className={estilo.fotoInteira} src={urlDaFoto(destino)} alt={titulo} />
    </>
  );
}
