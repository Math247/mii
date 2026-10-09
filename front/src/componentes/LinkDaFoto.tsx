import type { ReactNode } from "react";
import { Link } from "react-router";
import type { DestinoDaFoto } from "../api/cliente";

/**
 * O link que abre a foto **dentro do Mii** (a tela `/foto/:destino`).
 *
 * Antes, o link abria o endereço da imagem em outra aba. No aplicativo instalado
 * no celular, isso leva a outro navegador, que não tem a sessão do Mii: a foto
 * respondia "não autenticado". A tela interna carrega a imagem como parte do
 * próprio Mii, com a mesma sessão da página.
 */
export function LinkDaFoto({
  destino,
  titulo,
  children,
}: {
  destino: DestinoDaFoto;
  /** O título da tela da foto: "Território 21". */
  titulo: string;
  children: ReactNode;
}) {
  return (
    <Link to={`/foto/${destino}`} state={{ titulo }}>
      {children}
    </Link>
  );
}
