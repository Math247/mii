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
