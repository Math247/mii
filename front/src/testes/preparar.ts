/**
 * Preparação que roda antes de cada arquivo de teste.
 *
 * O `jest-dom` acrescenta afirmações que falam de DOM em vez de falarem
 * de objetos: `toBeVisible()`, `toHaveAccessibleName()`,
 * `toBeDisabled()`. A diferença não é de gosto -- elas verificam o que a
 * pessoa de fato percebe, e produzem mensagens de erro que dizem o que
 * está na tela quando falham.
 */
import "@testing-library/jest-dom/vitest";

import { vi } from "vitest";

// A data inicial de Registrar semana depende do relógio. Os testes a mantêm
// vazia (cada um digita a sua); o teste da abertura a liga com
// `vi.mocked(dataInicialDaReuniao).mockReturnValue(...)`.
vi.mock("../reuniao", () => ({ dataInicialDaReuniao: vi.fn(() => "") }));

// O jsdom não tem `showModal()` nem `close()` no <dialog>. O mínimo para os testes:
// abrir marca `open`; fechar tira a marca e dispara o evento `close`, como o navegador.
if (
  typeof HTMLDialogElement !== "undefined" &&
  !HTMLDialogElement.prototype.showModal
) {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
}
