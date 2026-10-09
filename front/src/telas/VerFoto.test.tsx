import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import { LinkDaFoto } from "../componentes/LinkDaFoto";
import { VerFoto } from "./VerFoto";

function abrir(inicial: string) {
  render(
    <MemoryRouter initialEntries={[inicial]}>
      <Routes>
        <Route
          path="/aqui"
          element={
            <LinkDaFoto destino={5} titulo="Território 21">
              Ver a foto
            </LinkDaFoto>
          }
        />
        <Route path="/foto/:destino" element={<VerFoto />} />
        <Route path="/" element={<p>Início</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("a foto dentro do Mii", () => {
  it("o link leva à tela da foto, com o título dado, e o Voltar volta", async () => {
    abrir("/aqui");
    const usuario = userEvent.setup();
    await usuario.click(screen.getByRole("link", { name: "Ver a foto" }));

    expect(screen.getByRole("heading", { name: "Território 21" })).toBeVisible();
    // A imagem é carregada como parte do próprio Mii, com a sessão da página.
    expect(screen.getByRole("img", { name: "Território 21" })).toHaveAttribute(
      "src",
      "/api/territorios/5/foto?v=0",
    );
    await usuario.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getByRole("link", { name: "Ver a foto" })).toBeVisible();
  });

  it("o mapa geral tem título próprio, e o Voltar de uma abertura direta vai ao início", async () => {
    abrir("/foto/geral");
    expect(screen.getByRole("img", { name: "Mapa dos territórios" })).toHaveAttribute(
      "src",
      "/api/mapa-dos-territorios?v=0",
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getByText("Início")).toBeVisible();
  });

  it("um endereço que não é foto leva ao início", () => {
    abrir("/foto/abc");
    expect(screen.getByText("Início")).toBeVisible();
  });
});
