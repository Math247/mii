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
