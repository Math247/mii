/**
 * Conversa com a API.
 *
 * Tudo que fala com o backend passa por aqui. Concentrar isso num arquivo
 * é o que torna possível garantir, olhando um lugar só, que o token de
 * CSRF vai em toda requisição que muda estado — e que nenhuma parte da
 * tela tenta guardar a sessão por conta própria.
 *
 * Repare no que **não** existe neste arquivo: nenhum `localStorage`,
 * nenhum token em memória, nenhum "estado de autenticação" guardado no
 * front. A sessão vive num cookie `httpOnly` que este código não
 * consegue ler nem precisa ler — o navegador o anexa sozinho, e a
 * verdade sobre estar logado ou não está sempre no servidor.
 *
 * É isso que a arquitetura de origem única (ADR 0002) compra: um front
 * que não custodia credencial nenhuma.
 */

const COOKIE_CSRF = "__Host-csrf";
const CABECALHO_CSRF = "X-CSRF-Token";

/** O papel que pode alterar tudo. O mesmo nome que o servidor usa. */
export const PAPEL_ADMINISTRADOR = "administrador";

/** O papel que altera só o território e apenas vê a reunião. */
export const PAPEL_TERRITORIO = "territorio";

/** O papel de quem só vê as próprias saídas do campo (ADR 0018). */
export const PAPEL_DIRIGENTE = "dirigente";

export type Usuario = {
  nome: string;
  papel: string;
  /**
   * A pessoa da conta dirige o campo. É dela, e não do papel: um
   * administrador que dirige também tem "Meu campo".
   */
  dirigente?: boolean;
};

/** Por que a requisição falhou, em termos que a tela entende. */
export type MotivoDaFalha =
  | "credenciais_invalidas"
  | "tentativas_demais"
  | "sobrecarregado"
  | "sem_permissao"
  | "nao_encontrada"
  | "invalido"
  | "conflito"
  | "rede"
  | "desconhecido";

export class FalhaNaApi extends Error {
  constructor(
    readonly motivo: MotivoDaFalha,
    readonly segundosParaTentar?: number,
    /** No conflito, o código do servidor: "nome_repetido", por exemplo. */
    readonly detalhe?: string,
    /** No conflito com dados (a troca do campo), o corpo do `detail`. */
    readonly extras?: Record<string, unknown>,
  ) {
    super(motivo);
    this.name = "FalhaNaApi";
  }
}

/**
 * Lê o token de CSRF do cookie.
 *
 * Este é o único cookie do sistema que o JavaScript consegue ler, e isso
 * é exigência do mecanismo de duplo envio: o servidor põe um valor no
 * cookie, o front o copia para um cabeçalho, e o servidor confere se os
 * dois batem.
 *
 * Funciona porque um site atacante consegue **provocar** uma requisição
 * do seu navegador (e o navegador anexaria o cookie sozinho), mas não
 * consegue **ler** o cookie do Mii para preencher o cabeçalho — a
 * política de mesma origem impede.
 */
function tokenDeCsrf(): string | null {
  for (const pedaco of document.cookie.split(";")) {
    const [nome, ...resto] = pedaco.trim().split("=");
    if (nome === COOKIE_CSRF) {
      return resto.join("=");
    }
  }
  return null;
}

async function pedir(caminho: string, opcoes: RequestInit = {}): Promise<Response> {
  const cabecalhos = new Headers(opcoes.headers);

  const mudaEstado = opcoes.method !== undefined && opcoes.method !== "GET";

  if (mudaEstado) {
    // Quem manda outro tipo (a foto, por exemplo) o declara; o padrão é JSON.
    if (!cabecalhos.has("Content-Type"))
      cabecalhos.set("Content-Type", "application/json");

    const token = tokenDeCsrf();
    if (token !== null) {
      cabecalhos.set(CABECALHO_CSRF, token);
    }
  }

  let resposta: Response;

  try {
    resposta = await fetch(caminho, {
      ...opcoes,
      headers: cabecalhos,

      // Explícito de propósito, embora seja o padrão: os cookies só vão
      // para a mesma origem. Trocar isto por "include" seria o primeiro
      // passo para quebrar a premissa do ADR 0002.
      credentials: "same-origin",
    });
  } catch {
    // `fetch` só rejeita quando a requisição nem chegou — sem rede, DNS
    // falhando, servidor fora. Resposta de erro do servidor **não** cai
    // aqui: um 500 é uma promessa resolvida com `ok: false`.
    throw new FalhaNaApi("rede");
  }

  if (!resposta.ok) {
    throw await falhaDe(resposta);
  }

  return resposta;
}

async function falhaDe(resposta: Response): Promise<FalhaNaApi> {
  if (resposta.status === 401) {
    return new FalhaNaApi("credenciais_invalidas");
  }

  if (resposta.status === 429) {
    const espera = Number(resposta.headers.get("Retry-After"));
    return new FalhaNaApi(
      "tentativas_demais",
      Number.isFinite(espera) ? espera : undefined,
    );
  }

  if (resposta.status === 503) {
    return new FalhaNaApi("sobrecarregado");
  }

  // 403 também é a resposta de CSRF inválido. Para a tela, os dois dizem
  // a mesma coisa: esta sessão não pode fazer isto agora.
  if (resposta.status === 403) {
    return new FalhaNaApi("sem_permissao");
  }

  if (resposta.status === 404) {
    return new FalhaNaApi("nao_encontrada");
  }

  // O front valida antes de enviar, então um 422 aqui é o servidor
  // recusando algo que a tela deixou passar -- um tipo de parte que foi
  // desativado no meio do caminho, por exemplo.
  if (resposta.status === 422) {
    return new FalhaNaApi("invalido");
  }

  // O conflito é o único erro em que a tela precisa do código: "já existe
  // uma parte com este nome" e "já existe, desativada" pedem frases
  // diferentes. Se o corpo não vier legível, fica sem detalhe.
  if (resposta.status === 409) {
    let detalhe: string | undefined;
    let extras: Record<string, unknown> | undefined;
    try {
      const corpo = (await resposta.json()) as { detail?: unknown };
      if (typeof corpo.detail === "string") detalhe = corpo.detail;
      else if (corpo.detail && typeof corpo.detail === "object") {
        extras = corpo.detail as Record<string, unknown>;
        if (typeof extras.codigo === "string") detalhe = extras.codigo;
      }
    } catch {
      detalhe = undefined;
    }
    return new FalhaNaApi("conflito", undefined, detalhe, extras);
  }

  return new FalhaNaApi("desconhecido");
}

export async function entrar(email: string, senha: string): Promise<void> {
  await pedir("/api/login", {
    method: "POST",
    body: JSON.stringify({ email, senha }),
  });
}

export async function sair(): Promise<void> {
  // O corpo vazio é de propósito: o middleware de tamanho da API exige
  // `Content-Length`, e uma requisição sem corpo nenhum levaria 411.
  await pedir("/api/logout", { method: "POST", body: "{}" });
}

/**
 * Pergunta ao servidor quem está logado.
 *
 * Devolve `null` quando não há ninguém — e note que isso **não** é um
 * erro: abrir o sistema deslogado é o caso mais comum que existe. Só
 * fracasso de verdade vira exceção.
 */
export async function quemSouEu(): Promise<Usuario | null> {
  try {
    const resposta = await pedir("/api/eu");
    return (await resposta.json()) as Usuario;
  } catch (erro) {
    if (erro instanceof FalhaNaApi && erro.motivo === "credenciais_invalidas") {
      return null;
    }
    throw erro;
  }
}

// ---------------------------------------------------------------------
// Pessoas e tipos de parte
// ---------------------------------------------------------------------

/**
 * Uma parte, com para quem ela é.
 *
 * `fila` é a fila dos irmãos: duas partes com a mesma fila andam juntas
 * para irmão ("quem faz Discurso faz Explicando"). `primeira` é a Leitura
 * da Bíblia, a única com lugar fixo na semana.
 */
export type TipoDeParte = {
  id: number;
  nome: string;
  ativo: boolean;
  para_irmas: boolean;
  para_irmaos: boolean;
  fila: number;
  primeira: boolean;
};

/** Uma parte, com quantas pessoas ativas de cada grupo estão marcadas. */
export type TipoDeParteComMarcadas = TipoDeParte & {
  marcadas: { irmas: number; irmaos: number };
};

export type DadosDaParte = {
  nome: string;
  para_irmas: boolean;
  para_irmaos: boolean;
};

export type Grupo = "irma" | "irmao";

/**
 * Uma pessoa da escala, no formato da API.
 *
 * O nome é "pessoa", e não "irmã", pelo mesmo motivo da tabela: há irmãs
 * e irmãos, e é a tela que diz qual. `grupo` nasce no cadastro e não muda.
 */
export type Pessoa = {
  id: number;
  nome: string;
  so_ajudante: boolean;
  ativa: boolean;
  partes: number[];
  grupo: Grupo;
  /** Dirige o campo. Só irmão; pode não ter parte da Escola. */
  dirigente?: boolean;
  /** O superintendente de circuito: um irmão só, e quem dirige a semana da visita. */
  superintendente?: boolean;
  /** Ancião: só uma marca no cadastro do irmão, que pode ser salvo só com ela. */
  anciao?: boolean;
};

export type DadosDaPessoa = {
  nome: string;
  so_ajudante: boolean;
  partes: number[];
  /** Só para irmão. Omitido, a marca não muda. */
  dirigente?: boolean;
  /** Só para irmão. Marcar um tira a marca do atual. */
  superintendente?: boolean;
  /** Só para irmão. Pode haver vários; o irmão pode ser salvo só com esta marca. */
  anciao?: boolean;
};

/** As partes ativas, na ordem da lista. Com `todas`, também as desativadas. */
export async function listarTiposDeParte(todas = false): Promise<TipoDeParte[]> {
  const resposta = await pedir(
    todas ? "/api/tipos-de-parte?todas=true" : "/api/tipos-de-parte",
  );
  return (await resposta.json()) as TipoDeParte[];
}

export async function buscarTipoDeParte(id: number): Promise<TipoDeParteComMarcadas> {
  const resposta = await pedir(`/api/tipos-de-parte/${id}`);
  return (await resposta.json()) as TipoDeParteComMarcadas;
}

export async function cadastrarTipoDeParte(dados: DadosDaParte): Promise<TipoDeParte> {
  const resposta = await pedir("/api/tipos-de-parte", {
    method: "POST",
    body: JSON.stringify(dados),
  });
  return (await resposta.json()) as TipoDeParte;
}

export async function atualizarTipoDeParte(
  id: number,
  dados: DadosDaParte & { ativo: boolean },
): Promise<TipoDeParte> {
  const resposta = await pedir(`/api/tipos-de-parte/${id}`, {
    method: "PUT",
    body: JSON.stringify(dados),
  });
  return (await resposta.json()) as TipoDeParte;
}

export async function listarPessoas(): Promise<Pessoa[]> {
  const resposta = await pedir("/api/pessoas");
  return (await resposta.json()) as Pessoa[];
}

export async function buscarPessoa(id: number): Promise<Pessoa> {
  const resposta = await pedir(`/api/pessoas/${id}`);
  return (await resposta.json()) as Pessoa;
}

export async function cadastrarPessoa(
  dados: DadosDaPessoa & { grupo: Grupo; ativa?: boolean },
): Promise<Pessoa> {
  const resposta = await pedir("/api/pessoas", {
    method: "POST",
    body: JSON.stringify(dados),
  });
  return (await resposta.json()) as Pessoa;
}

export async function atualizarPessoa(
  id: number,
  dados: DadosDaPessoa & { ativa: boolean },
): Promise<Pessoa> {
  const resposta = await pedir(`/api/pessoas/${id}`, {
    method: "PUT",
    body: JSON.stringify(dados),
  });
  return (await resposta.json()) as Pessoa;
}

/** O que some junto com a pessoa quando ela é apagada. */
export type ImpactoDeApagar = {
  partes: number;
  ausencias: number;
  territorios_feitos: number;
  dias_de_campo: number;
  /** Não vai junto: impede apagar. A conta se desativa em Usuários. */
  tem_conta: boolean;
};

export async function buscarImpactoDeApagar(id: number): Promise<ImpactoDeApagar> {
  const resposta = await pedir(`/api/pessoas/${id}/impacto`);
  return (await resposta.json()) as ImpactoDeApagar;
}

/** Apaga a pessoa e tudo o que é dela. Não se desfaz. */
export async function apagarPessoa(id: number): Promise<void> {
  await pedir(`/api/pessoas/${id}`, { method: "DELETE", body: "{}" });
}

// ---------------------------------------------------------------------
// Semanas e histórico
// ---------------------------------------------------------------------

export type Parte = {
  tipo_de_parte_id: number;
  /** Na parte de irmão, o irmão: a coluna diz quem fez a parte. */
  principal_id: number;
  /** `null` na parte de irmão, que é de uma pessoa só. */
  ajudante_id: number | null;
  /** Se ela só cobriu a parte de outra: a fila ignora, o par conta. */
  principal_substituta?: boolean;
  ajudante_substituta?: boolean;
};

export type Historico = {
  /** Só os tipos com pelo menos uma parte. O zero é a tela que mostra. */
  contagem: { tipo_de_parte_id: number; quantidade: number }[];
  ultima: UltimaParte | null;
  /** Quem já foi ajudante dela. O par é direcionado. */
  ajudantes: number[];
  /** A parte mais recente em que ela só cobriu outra irmã. */
  ultima_substituicao: UltimaParte | null;
  /** Quantas ela cobriu depois da `ultima`. */
  substituicoes_depois: number;
};

/** As partes registradas numa data. Semana sem registro vem vazia. */
export async function buscarSemana(data: string): Promise<Parte[]> {
  const resposta = await pedir(`/api/semanas/${data}`);
  return ((await resposta.json()) as { partes: Parte[] }).partes;
}

/**
 * Grava a semana inteira, no lugar do que houvesse naquela data. Uma
 * lista vazia apaga o registro.
 */
export async function gravarSemana(data: string, partes: Parte[]): Promise<Parte[]> {
  const resposta = await pedir(`/api/semanas/${data}`, {
    method: "PUT",
    body: JSON.stringify({ partes }),
  });
  return ((await resposta.json()) as { partes: Parte[] }).partes;
}

export async function buscarHistorico(pessoaId: number): Promise<Historico> {
  const resposta = await pedir(`/api/pessoas/${pessoaId}/historico`);
  return (await resposta.json()) as Historico;
}

// ---------------------------------------------------------------------
// Rodízio
// ---------------------------------------------------------------------

export type UltimaParte = {
  data: string;
  papel: "principal" | "ajudante";
  /** A parte que foi. Vem no histórico de uma pessoa; a fila não o manda. */
  tipo_de_parte_id?: number | null;
};

export type PosicaoNaFila = {
  pessoa_id: number;
  /** A partir de 1, como a tela mostra: "1º". */
  posicao: number;
  ultima: UltimaParte | null;
  /** O último dia da ausência, se ela está ausente na data `em`. */
  ausente_ate: string | null;
};

export type ParFeito = { principal_id: number; ajudante_id: number };

/** Uma fila dos irmãos: as partes dela e quem a faz, na ordem do rodízio. */
export type FilaDosIrmaos = {
  fila: number;
  tipos: number[];
  pessoas: {
    pessoa_id: number;
    posicao: number;
    /** A última parte **desta fila**, e qual parte foi. */
    ultima: { data: string; tipo_de_parte_id: number } | null;
    ausente_ate: string | null;
  }[];
};

/** Quem tem parte em outra data do mês da reunião, e em quais dias. */
export type NoMes = { pessoa_id: number; dias: string[] };

/**
 * `sem` é a data da semana em edição. O que já está gravado nela fica de
 * fora da conta, porque salvar vai substituí-lo: sem isso, reabrir uma
 * semana para corrigir acusaria cada dupla dela de repetida.
 */
function comSem(caminho: string, sem: string | null): string {
  return sem ? `${caminho}?sem=${encodeURIComponent(sem)}` : caminho;
}

/**
 * As ativas na ordem do rodízio: quem fez parte há mais tempo primeiro.
 *
 * `em` é a data em que se pergunta quem está ausente -- a da reunião, ou
 * hoje. Vai da tela, e não do servidor, porque é a tela que sabe a data de
 * quem está usando: o servidor roda em UTC.
 */
export async function buscarFila(
  sem: string | null = null,
  em: string | null = null,
): Promise<PosicaoNaFila[]> {
  const parametros = new URLSearchParams();
  if (sem) parametros.set("sem", sem);
  if (em) parametros.set("em", em);
  const consulta = parametros.toString();
  const resposta = await pedir(consulta ? `/api/fila?${consulta}` : "/api/fila");
  return (await resposta.json()) as PosicaoNaFila[];
}

/** Os pares que já aconteceram, cada um na sua direção. */
export async function buscarFilasDosIrmaos(
  sem: string | null = null,
  em: string | null = null,
): Promise<FilaDosIrmaos[]> {
  const parametros = new URLSearchParams();
  if (sem) parametros.set("sem", sem);
  if (em) parametros.set("em", em);
  const consulta = parametros.toString();
  const resposta = await pedir(
    consulta ? `/api/filas-dos-irmaos?${consulta}` : "/api/filas-dos-irmaos",
  );
  return (await resposta.json()) as FilaDosIrmaos[];
}

/** A regra do mês: quem já tem parte em outra data do mês de `em`. */
export async function buscarNoMes(em: string): Promise<NoMes[]> {
  const resposta = await pedir(`/api/no-mes?em=${encodeURIComponent(em)}`);
  return (await resposta.json()) as NoMes[];
}

export async function buscarPares(sem: string | null = null): Promise<ParFeito[]> {
  const resposta = await pedir(comSem("/api/pares", sem));
  return (await resposta.json()) as ParFeito[];
}

export type Etiqueta =
  | "par_repetido"
  | "dupla_invertida"
  | "fora_da_ordem"
  | "repetiu_principal"
  | "repetiu_ajudante";

export type ParteParaSugerir = {
  /** Só a parte a completar precisa do tipo; a completa volta como está. */
  tipo_de_parte_id: number | null;
  principal_id: number | null;
  ajudante_id: number | null;
  /** Duplas já recusadas nesta parte com "Outra sugestão". */
  evitar: ParFeito[];
  /** De quem é a parte. A tela sempre diz; sem isso, vale o da parte. */
  grupo?: "irmas" | "irmao";
  /** Os irmãos já recusados nesta parte com "Outra sugestão". */
  evitar_irmaos?: number[];
};

export type DuplaSugerida = {
  principal_id: number;
  /** `null` na parte de irmão, que é de uma pessoa só. */
  ajudante_id: number | null;
  etiquetas: Etiqueta[];
};

/** Quantas recusas, somadas todas as partes, cabem num pedido. */
export const MAXIMO_DE_RECUSAS = 30;

/**
 * As duplas sugeridas para a semana. Não grava nada: a semana só é
 * gravada ao salvar. Cada posição da resposta corresponde à parte pedida;
 * `null` é a parte para a qual não sobrou dupla possível.
 */
export async function sugerirSemana(
  data: string,
  partes: ParteParaSugerir[],
  /** Quem está em partes que ficaram fora do pedido. */
  ocupadas: number[] = [],
): Promise<(DuplaSugerida | null)[]> {
  const resposta = await pedir("/api/sugestao", {
    method: "POST",
    body: JSON.stringify({ data, partes, ocupadas }),
  });
  return ((await resposta.json()) as { partes: (DuplaSugerida | null)[] }).partes;
}

// ---------------------------------------------------------------------
// Ausências
// ---------------------------------------------------------------------

export type Ausencia = { id: number; inicio: string; fim: string };

export async function listarAusencias(pessoaId: number): Promise<Ausencia[]> {
  const resposta = await pedir(`/api/pessoas/${pessoaId}/ausencias`);
  return (await resposta.json()) as Ausencia[];
}

export async function criarAusencia(
  pessoaId: number,
  inicio: string,
  fim: string,
): Promise<Ausencia> {
  const resposta = await pedir(`/api/pessoas/${pessoaId}/ausencias`, {
    method: "POST",
    body: JSON.stringify({ inicio, fim }),
  });
  return (await resposta.json()) as Ausencia;
}

export async function apagarAusencia(
  pessoaId: number,
  ausenciaId: number,
): Promise<void> {
  await pedir(`/api/pessoas/${pessoaId}/ausencias/${ausenciaId}`, { method: "DELETE" });
}

/**
 * Quem está ausente na data, com o último dia do período. É a etiqueta
 * "Ausente até" da lista de irmãos, que não tem fila de onde tirá-la, e
 * o aviso no cartão de uma parte de irmão em Registrar semana.
 */
export async function buscarAusentes(
  em: string,
): Promise<{ pessoa_id: number; ate: string }[]> {
  const resposta = await pedir(`/api/ausentes?em=${encodeURIComponent(em)}`);
  return (await resposta.json()) as { pessoa_id: number; ate: string }[];
}

// ---------------------------------------------------------------------
// Usuários e convites
// ---------------------------------------------------------------------

/** Uma conta de acesso. O nome é o do cadastro da pessoa (ADR 0017). */
export type UsuarioDaLista = {
  id: number;
  nome: string;
  email: string;
  papel: string;
  ativo: boolean;
  /** `null` só nas contas de antes da ligação, até o administrador ligá-las. */
  pessoa_id: number | null;
};

export type ConviteGerado = { token: string; papel: string; expira_em: string };

export async function listarUsuarios(): Promise<UsuarioDaLista[]> {
  const resposta = await pedir("/api/usuarios");
  return (await resposta.json()) as UsuarioDaLista[];
}

export async function alterarUsuario(
  id: number,
  dados: { papel: string; ativo: boolean; pessoa_id?: number },
): Promise<UsuarioDaLista> {
  const resposta = await pedir(`/api/usuarios/${id}`, {
    method: "PUT",
    body: JSON.stringify(dados),
  });
  return (await resposta.json()) as UsuarioDaLista;
}

/** Gera o convite de uma pessoa do cadastro: a conta nasce ligada a ela. */
export async function gerarConvite(
  papel: string,
  pessoaId: number,
): Promise<ConviteGerado> {
  const resposta = await pedir("/api/convites", {
    method: "POST",
    body: JSON.stringify({ papel, pessoa_id: pessoaId }),
  });
  return (await resposta.json()) as ConviteGerado;
}

/** O primeiro nome de quem o convite espera. Não exige sessão nem gasta o convite. */
export async function paraQuemEOConvite(token: string): Promise<string> {
  const resposta = await pedir(`/api/convites/${encodeURIComponent(token)}`);
  return ((await resposta.json()) as { nome: string }).nome;
}

/** Aceita um convite: cria a conta, com o nome do cadastro. Não exige sessão. */
export async function aceitarConvite(dados: {
  token: string;
  email: string;
  senha: string;
}): Promise<void> {
  await pedir("/api/convites/aceitar", {
    method: "POST",
    body: JSON.stringify(dados),
  });
}

/** O link de nova senha de uma conta: aparece uma vez só (o servidor guarda o hash). */
export async function gerarRedefinicao(
  usuarioId: number,
): Promise<{ token: string; expira_em: string }> {
  const resposta = await pedir(`/api/usuarios/${usuarioId}/redefinicao`, {
    method: "POST",
  });
  return (await resposta.json()) as { token: string; expira_em: string };
}

/** O primeiro nome de quem o link espera. Não exige sessão nem gasta o link. */
export async function paraQuemERedefinicao(token: string): Promise<string> {
  const resposta = await pedir(`/api/redefinicoes/${encodeURIComponent(token)}`);
  return ((await resposta.json()) as { nome: string }).nome;
}

/** Define a senha nova com o link. Não exige sessão e não abre uma. */
export async function usarRedefinicao(dados: {
  token: string;
  senha: string;
}): Promise<void> {
  await pedir("/api/redefinicoes/usar", {
    method: "POST",
    body: JSON.stringify(dados),
  });
}

// ---------------------------------------------------------------------
// Eventos da semana
// ---------------------------------------------------------------------

export type TipoDeEvento = "sem_reuniao" | "muda_dia";

/** `semana` é sempre a quarta-feira; `dia` só quando a reunião muda de dia. */
export type Evento = {
  semana: string;
  tipo: TipoDeEvento;
  dia: string | null;
  descricao: string | null;
  /** A semana é a da visita do superintendente: o Território a liga sozinho. */
  visita: boolean;
};

export async function listarEventos(de: string, ate: string): Promise<Evento[]> {
  const resposta = await pedir(`/api/eventos?de=${de}&ate=${ate}`);
  return (await resposta.json()) as Evento[];
}

export async function gravarEvento(
  semana: string,
  dados: {
    tipo: TipoDeEvento;
    dia?: string | null;
    descricao?: string | null;
    visita?: boolean;
  },
): Promise<Evento> {
  const resposta = await pedir(`/api/eventos/${semana}`, {
    method: "PUT",
    body: JSON.stringify(dados),
  });
  return (await resposta.json()) as Evento;
}

export async function apagarEvento(semana: string): Promise<void> {
  await pedir(`/api/eventos/${semana}`, { method: "DELETE", body: "{}" });
}

// ---------------------------------------------------------------------
// Território (cadastro)
// ---------------------------------------------------------------------

export type Territorio = {
  id: number;
  numero: number;
  cor: string | null;
  ativo: boolean;
  /** Quantas quadras tem: 1 é a A, 2 é a A e a B, e assim por diante. */
  quadras?: number;
};

export type DadosDoTerritorio = {
  numero: number;
  cor: string | null;
  quadras?: number;
};

export type Dirigente = {
  id: number;
  nome: string;
  dirigente: boolean;
  superintendente?: boolean;
};

/** `dia_da_semana`: 1 = segunda ... 7 = domingo. `ativo`: o dia tem campo. */
export type DiaDoCampo = {
  dia_da_semana: number;
  ativo: boolean;
  /** Mais de um quando os dirigentes se alternam a cada semana. */
  dirigentes: number[];
  /** A hora (0 a 23) em que o Mii pergunta ao dirigente como foi o campo. */
  hora_da_enquete?: number;
  /** Dos fixos, o que vai ao relatório quando há mais de um (nulo: ninguém). */
  relatorio?: number | null;
};

export async function listarTerritorios(): Promise<Territorio[]> {
  return (await (await pedir("/api/territorios")).json()) as Territorio[];
}

export async function criarTerritorio(dados: DadosDoTerritorio): Promise<Territorio> {
  const resposta = await pedir("/api/territorios", {
    method: "POST",
    body: JSON.stringify(dados),
  });
  return (await resposta.json()) as Territorio;
}

export async function atualizarTerritorio(
  id: number,
  dados: DadosDoTerritorio & { ativo: boolean },
): Promise<Territorio> {
  const resposta = await pedir(`/api/territorios/${id}`, {
    method: "PUT",
    body: JSON.stringify(dados),
  });
  return (await resposta.json()) as Territorio;
}

export async function listarDirigentes(): Promise<Dirigente[]> {
  return (await (await pedir("/api/dirigentes")).json()) as Dirigente[];
}

export async function listarDiasDoCampo(): Promise<DiaDoCampo[]> {
  return (await (await pedir("/api/dias-do-campo")).json()) as DiaDoCampo[];
}

export async function gravarDiaDoCampo(
  dia: number,
  dados: {
    ativo: boolean;
    dirigentes: number[];
    hora_da_enquete?: number;
    relatorio?: number | null;
  },
): Promise<DiaDoCampo> {
  const resposta = await pedir(`/api/dias-do-campo/${dia}`, {
    method: "PUT",
    body: JSON.stringify(dados),
  });
  return (await resposta.json()) as DiaDoCampo;
}

// ---------------------------------------------------------------------
// Saídas do campo: o cadastro do que cada saída aceita
// ---------------------------------------------------------------------

/**
 * `todos_menos`: a saída aceita todos os territórios, menos os da lista.
 * `somente`: aceita só os da lista.
 */
export type ModoDaSaida = "todos_menos" | "somente";

/**
 * Uma saída do campo: um dia da semana e uma posição nele (domingo 1, domingo
 * 2). Saídas no mesmo dia e posição são variantes (as casas do domingo): o
 * dono escolhe uma por semana.
 */
export type Saida = {
  id: number;
  dia_da_semana: number;
  posicao: number;
  nome: string;
  modo: ModoDaSaida;
  ativa: boolean;
  territorios: number[];
  /** Escolhida no Calendário, é a única saída do dia: as outras ficam sem saída. */
  unica_do_dia?: boolean;
};

export type DadosDaSaida = {
  dia_da_semana: number;
  posicao: number;
  nome: string;
  modo: ModoDaSaida;
  territorios: number[];
  unica_do_dia?: boolean;
};

export async function listarSaidas(): Promise<Saida[]> {
  return (await (await pedir("/api/saidas-do-campo")).json()) as Saida[];
}

export async function criarSaida(dados: DadosDaSaida): Promise<Saida> {
  const resposta = await pedir("/api/saidas-do-campo", {
    method: "POST",
    body: JSON.stringify(dados),
  });
  return (await resposta.json()) as Saida;
}

export async function atualizarSaida(
  id: number,
  dados: DadosDaSaida & { ativa: boolean },
): Promise<Saida> {
  const resposta = await pedir(`/api/saidas-do-campo/${id}`, {
    method: "PUT",
    body: JSON.stringify(dados),
  });
  return (await resposta.json()) as Saida;
}

// ---------------------------------------------------------------------
// O campo: a fila dos territórios e o que cada saída tem em mãos
// ---------------------------------------------------------------------

export type Atribuicao = {
  id: number;
  territorio_id: number;
  /** Vazio: o território é da saída, de todos os dirigentes dela. */
  dirigente_id: number | null;
  dia_da_semana: number;
  posicao: number;
  /** Vazio nas atribuições de antes de a saída virar cadastro. */
  saida_id: number | null;
  inicio: string;
} & NotaDoTerritorio;

/**
 * Até onde o território em mãos foi feito: o texto, quem anotou por último e o
 * estado das quadras (índice 0 = A). Pendente é a quadra que não está em nenhuma
 * das duas listas.
 */
export type NotaDoTerritorio = {
  nota?: string | null;
  nota_em?: string | null;
  nota_por_nome?: string | null;
  quadras?: number;
  quadras_feitas?: number[];
  quadras_em_parte?: number[];
};

/**
 * Grava o texto e (se vierem) as quadras do território em mãos. Texto vazio apaga
 * o texto. Só quem altera o campo; o dirigente escreve só o texto, por
 * `anotarComoDirigente`, e as quadras ele dá na enquete.
 */
export async function anotarTerritorio(
  atribuicaoId: number,
  nota: string,
  quadras?: { feitas: number[]; emParte: number[] },
): Promise<void> {
  await pedir(`/api/campo/atribuicoes/${atribuicaoId}/nota`, {
    method: "PUT",
    body: JSON.stringify({
      nota,
      ...(quadras
        ? { quadras_feitas: quadras.feitas, quadras_em_parte: quadras.emParte }
        : {}),
    }),
  });
}

/**
 * A observação do território em mãos, escrita pelo dirigente em Meu campo. É o
 * mesmo texto da nota de quem altera o campo; as quadras não vão por aqui.
 */
export async function anotarComoDirigente(
  atribuicaoId: number,
  nota: string,
): Promise<void> {
  await pedir(`/api/meu-campo/atribuicoes/${atribuicaoId}/nota`, {
    method: "PUT",
    body: JSON.stringify({ nota }),
  });
}

/** O que o dirigente respondeu na enquete do dia (ADR 0020). */
export type RespostaDaEnquete = "terminou" | "continua" | "sem_campo";

export type RelatoDoDia = {
  resposta: RespostaDaEnquete;
  /** O que ele marcou nesse dia (índice 0 = A). */
  quadras_feitas: number[];
  quadras_em_parte: number[];
  pessoa_nome: string | null;
};

/** O relato de uma atribuição numa data, como o Fechar a semana o lê. */
export type RelatoDoCampo = RelatoDoDia & {
  atribuicao_id: number;
  data: string;
};

/** Um território na fila: do feito há mais tempo ao feito há menos. */
export type NaFila = {
  territorio_id: number;
  /** Vazio: nunca foi feito. */
  ultima_vez: string | null;
  /** O dia da semana em que está em mãos agora, se está. */
  em_maos_no_dia: number | null;
};

export type Campanha = {
  nome: string | null;
  inicio: string;
  fim_previsto: string;
};

/** Um lugar (a data e a posição nela) em que a saída não acontece na semana. */
export type SemSaida = {
  data: string;
  posicao: number;
  /** A casa que, escolhida no Calendário, derrubou o lugar (nulo: marcado à mão). */
  pela_casa?: number | null;
};

/** A semana da visita do superintendente, quando está ligada. */
export type Visita = {
  id: number;
  superintendente_id: number;
  superintendente_nome: string;
  inicio: string;
};

export type EstadoDoCampo = {
  campanha: Campanha | null;
  visita: Visita | null;
  /** O irmão marcado como superintendente de circuito: quem dirige a visita. */
  superintendente: { id: number; nome: string } | null;
  atribuicoes: Atribuicao[];
  fila: NaFila[];
  sem_saida: SemSaida[];
  /** O que está pausado para a visita: aberto, mas o campo o ignora até ela acabar. */
  pausadas: Atribuicao[];
  /** As segundas das semanas que o dono fechou (as últimas oito). */
  semanas_fechadas: string[];
  /** As respostas das enquetes do que está em mãos, da mais antiga à mais nova. */
  relatos?: RelatoDoCampo[];
};

export type Proposta = {
  territorio_id: number | null;
  /** `fila`: o primeiro da fila do grupo. Sem território, o motivo diz por quê. */
  motivo: "fila" | "sem_livre" | "sem_permitidos";
};

export type PropostaDaSaida = Proposta & {
  saida_id: number;
};

/**
 * Um território para cada vaga pedida, sem repetir (o Preencher): a mesma saída
 * repetida pede mais de um. `reservados` são os que o dono já escolheu e ainda
 * não salvou; `excluidos`, os que não se quer propor agora (o que uma saída
 * acabou de entregar).
 */
export async function buscarPropostas(
  saidas: number[],
  reservados: number[] = [],
  excluidos: number[] = [],
): Promise<PropostaDaSaida[]> {
  const parametros = new URLSearchParams();
  for (const s of saidas) parametros.append("saidas", String(s));
  for (const r of reservados) parametros.append("reservados", String(r));
  for (const e of excluidos) parametros.append("excluidos", String(e));
  const resposta = await pedir(`/api/campo/propostas?${parametros.toString()}`);
  return ((await resposta.json()) as { propostas: PropostaDaSaida[] }).propostas;
}

export type Troca = "outro_fica_com_o_meu" | "eu_fico_com_o_meu";

export type FeitoRegistrado = {
  precisam_de_territorio: { dirigente_id: number | null; dia_da_semana: number }[];
};

export async function buscarCampo(): Promise<EstadoDoCampo> {
  return (await (await pedir("/api/campo")).json()) as EstadoDoCampo;
}

/** Uma vez que o território foi feito. `pegou` vazio: foi lançado sem atribuição. */
export type VezFeita = {
  id: number;
  dirigente_id: number;
  pegou: string | null;
  entregou: string;
};

export type DoRelatorio = {
  territorio_id: number;
  feitos: VezFeita[];
  /** Desde quando está em mãos agora, se está. */
  em_maos_desde: string | null;
  ultima_vez: string | null;
  /** Desde quando espera pela visita (pausado), se espera. */
  em_espera_desde?: string | null;
};

export async function buscarRelatorio(
  inicio: string,
  fim: string,
): Promise<DoRelatorio[]> {
  const resposta = await pedir(`/api/campo/relatorio?inicio=${inicio}&fim=${fim}`);
  return ((await resposta.json()) as { territorios: DoRelatorio[] }).territorios;
}

export async function registrarFeito(dados: {
  territorio_id: number;
  data: string;
  dirigente_id: number;
  troca?: Troca;
  /** De qual saída o dirigente é; só importa no dia com mais de uma. */
  saida_id?: number;
  /** O dia em que o dirigente saiu com o território; vazio: não se sabe. */
  pegou?: string;
  /** Qual atribuição em mãos este feito termina: o dia da data não decide o lugar. */
  atribuicao_id?: number;
}): Promise<FeitoRegistrado> {
  const resposta = await pedir("/api/campo/feitos", {
    method: "POST",
    body: JSON.stringify(dados),
  });
  return (await resposta.json()) as FeitoRegistrado;
}

/** O registro inteiro como deve ficar; `pegou` vazio: não se sabe quando pegou. */
export async function corrigirFeito(
  id: number,
  dados: { data: string; dirigente_id: number; pegou: string | null },
): Promise<void> {
  await pedir(`/api/campo/feitos/${id}`, {
    method: "PUT",
    body: JSON.stringify(dados),
  });
}

/** Apaga o feito e a atribuição que ele fechou. */
export async function apagarFeito(id: number): Promise<void> {
  await pedir(`/api/campo/feitos/${id}`, { method: "DELETE" });
}

export async function atribuirTerritorio(dados: {
  /** O território é sempre da saída: quem dirigir nela fica com ele até terminar. */
  saida_id: number;
  territorio_id: number;
  data: string;
  /** O id da atribuição aberta, deste lugar, que sai; as outras ficam. */
  no_lugar_de?: number;
  /** Nada sai, e o lugar ganha mais um território (o sábado com dois). */
  acrescentar?: boolean;
}): Promise<{ id: number; avisos: string[] }> {
  const resposta = await pedir("/api/campo/atribuicoes", {
    method: "POST",
    body: JSON.stringify(dados),
  });
  return (await resposta.json()) as { id: number; avisos: string[] };
}

/** O território volta para a fila sem contar como feito (Fechar a semana). */
export async function liberarTerritorio(
  atribuicaoId: number,
  data: string,
): Promise<void> {
  await pedir(`/api/campo/atribuicoes/${atribuicaoId}/liberar`, {
    method: "POST",
    body: JSON.stringify({ data }),
  });
}

/**
 * Corrigir o fechamento, para o que ficou em mãos ou pausado: terminou em tal dia.
 * Vale na semana fechada e no pausado, ao contrário do "Terminou" do fechamento.
 */
export async function terminarNaCorrecao(
  atribuicaoId: number,
  dados: { data: string; dirigente_id: number },
): Promise<void> {
  await pedir(`/api/campo/atribuicoes/${atribuicaoId}/terminar`, {
    method: "POST",
    body: JSON.stringify(dados),
  });
}

/** A mesma correção, mas o território volta para a fila sem contar como feito. */
export async function devolverNaCorrecao(
  atribuicaoId: number,
  data: string,
): Promise<void> {
  await pedir(`/api/campo/atribuicoes/${atribuicaoId}/devolver`, {
    method: "POST",
    body: JSON.stringify({ data }),
  });
}

/** O território espera pela visita e volta depois dela (Fechar a semana). */
export async function pausarTerritorio(atribuicaoId: number): Promise<void> {
  await pedir(`/api/campo/atribuicoes/${atribuicaoId}/pausar`, { method: "POST" });
}

/** O que esperava pela visita volta para as saídas. */
export async function retomarPausadas(): Promise<void> {
  await pedir("/api/campo/pausadas/retomar", { method: "POST" });
}

/** Marca a semana (pela segunda-feira) como fechada. */
export async function fecharSemana(segunda: string): Promise<void> {
  await pedir(`/api/campo/semanas-fechadas/${segunda}`, { method: "PUT" });
}

/** Marca que a saída deste lugar não acontece na semana da data. */
export async function marcarSemSaida(data: string, posicao: number): Promise<void> {
  await pedir(`/api/campo/sem-saida/${data}/${posicao}`, { method: "PUT" });
}

/** Tira a marca: a saída volta a acontecer. */
export async function desmarcarSemSaida(data: string, posicao: number): Promise<void> {
  await pedir(`/api/campo/sem-saida/${data}/${posicao}`, { method: "DELETE" });
}

/** Quem dirige e a casa de um lugar (data e posição) numa data: a escala do campo. */
export type DaEscala = {
  data: string;
  posicao: number;
  dirigente_id: number | null;
  /** A casa do domingo escolhida para a data (a variante da saída). */
  saida_id: number | null;
};

/** Um território dado a um lugar numa data, em mãos ou já entregue. */
export type DoLugar = {
  atribuicao_id: number;
  territorio_id: number;
  data: string;
  posicao: number;
  saida_id: number | null;
  em_maos: boolean;
};

/** A escala, o "sem saída" e os territórios de cada lugar num intervalo de datas. */
export type CalendarioDoCampo = {
  escala: DaEscala[];
  sem_saida: SemSaida[];
  territorios: DoLugar[];
  /** As segundas das semanas com visita do superintendente, marcadas em Eventos. */
  semanas_de_visita: string[];
};

/** O calendário de `de` a `ate` (aaaa-mm-dd), no máximo 62 dias. */
export async function buscarEscala(
  de: string,
  ate: string,
): Promise<CalendarioDoCampo> {
  const resposta = await pedir(`/api/campo/escala?de=${de}&ate=${ate}`);
  return (await resposta.json()) as CalendarioDoCampo;
}

/** Diz quem dirige e a casa do lugar na data. Os dois vazios apagam a escala. */
export async function gravarEscala(
  data: string,
  posicao: number,
  dados: { dirigente_id: number | null; saida_id: number | null },
): Promise<void> {
  await pedir(`/api/campo/escala/${data}/${posicao}`, {
    method: "PUT",
    body: JSON.stringify(dados),
  });
}

/** Desliga a visita: o que sobrou dela em mãos volta para a fila, e o pausado volta. */
export async function encerrarVisita(data: string): Promise<void> {
  await pedir("/api/campo/visita/encerrar", {
    method: "POST",
    body: JSON.stringify({ data }),
  });
}

export async function iniciarCampanha(dados: {
  inicio: string;
  fim_previsto: string;
  nome?: string | null;
}): Promise<void> {
  await pedir("/api/campanha", { method: "POST", body: JSON.stringify(dados) });
}

export async function encerrarCampanha(data: string): Promise<void> {
  await pedir("/api/campanha/encerrar", {
    method: "POST",
    body: JSON.stringify({ data }),
  });
}

// ---------------------------------------------------------------------
// Fotos dos territórios
// ---------------------------------------------------------------------

export type FotosExistentes = { geral: boolean; territorios: number[] };

/** O destino de uma foto: o id de um território, ou "geral" (o mapa). */
export type DestinoDaFoto = number | "geral";

export const TAMANHO_MAXIMO_DA_FOTO = 3 * 1024 * 1024;
export const TIPOS_DE_FOTO = ["image/jpeg", "image/png", "image/webp"];

function caminhoDaFoto(destino: DestinoDaFoto): string {
  return destino === "geral"
    ? "/api/mapa-dos-territorios"
    : `/api/territorios/${destino}/foto`;
}

/** O endereço da imagem, para um `<img>` ou um link. `versao` fura o cache. */
export function urlDaFoto(destino: DestinoDaFoto, versao = 0): string {
  return `${caminhoDaFoto(destino)}?v=${versao}`;
}

// ---------------------------------------------------------------------
// Meu campo (ADR 0018)
// ---------------------------------------------------------------------

export type TerritorioDaSaida = {
  id: number;
  numero: number;
  cor: string | null;
  tem_foto: boolean;
  /** A atribuição deste território na saída: é nela que a nota se grava. */
  atribuicao_id: number | null;
  /** O que ele respondeu na enquete desta data; vazio até responder. */
  relato?: RelatoDoDia | null;
} & NotaDoTerritorio;

/** Uma saída que a pessoa da sessão dirige, com o que estava em mãos nela. */
export type MinhaSaida = {
  data: string;
  posicao: number;
  /** O dia tem mais de uma saída: "Domingo 2", e não só "Domingo". */
  varios_no_dia: boolean;
  /** O nome da casa, só onde a saída tem mais de uma. */
  casa: string | null;
  territorios: TerritorioDaSaida[];
};

export type MeuCampo = { segunda: string; hoje: string; saidas: MinhaSaida[] };

/** A chave pública do Mii para o Web Push, ou `null` se o aviso está desligado. */
export async function buscarChaveDoAviso(): Promise<string | null> {
  const resposta = await pedir("/api/avisos/chave");
  return ((await resposta.json()) as { chave_publica: string | null }).chave_publica;
}

/** Guarda a inscrição deste aparelho (o `toJSON()` da `PushSubscription`). */
export async function inscreverNoAviso(inscricao: PushSubscriptionJSON): Promise<void> {
  await pedir("/api/avisos/inscricao", {
    method: "POST",
    body: JSON.stringify(inscricao),
  });
}

/** Apaga a inscrição deste aparelho. */
export async function cancelarAviso(endpoint: string): Promise<void> {
  await pedir("/api/avisos/inscricao", {
    method: "DELETE",
    body: JSON.stringify({ endpoint }),
  });
}

/** Responde a enquete do dia. Uma vez só: a segunda resposta recebe 409. */
export async function responderEnquete(dados: {
  atribuicao_id: number;
  data: string;
  resposta: RespostaDaEnquete;
  quadras_feitas: number[];
  quadras_em_parte: number[];
}): Promise<void> {
  await pedir("/api/meu-campo/relatos", {
    method: "POST",
    body: JSON.stringify(dados),
  });
}

/** As saídas que eu dirijo nesta semana e na seguinte. */
export async function buscarMeuCampo(): Promise<MeuCampo> {
  return (await (await pedir("/api/meu-campo")).json()) as MeuCampo;
}

/**
 * O endereço para **baixar** a foto de um território: o servidor a entrega como
 * arquivo e dá o nome (`territorio-21.jpg`), que o cliente não saberia montar,
 * porque o tipo da imagem só vem na resposta.
 */
export function urlParaBaixar(territorioId: number): string {
  return `${caminhoDaFoto(territorioId)}?baixar=1`;
}

/** A foto de um território como `File`, com o nome que o servidor deu. */
export async function fotoComoArquivo(territorioId: number): Promise<File> {
  const resposta = await pedir(urlParaBaixar(territorioId));
  const disposicao = resposta.headers.get("Content-Disposition") ?? "";
  const nome =
    /filename="([^"]+)"/.exec(disposicao)?.[1] ?? `territorio-${territorioId}`;
  const dados = await resposta.blob();
  return new File([dados], nome, { type: dados.type });
}

export async function listarFotos(): Promise<FotosExistentes> {
  return (await (await pedir("/api/fotos-dos-territorios")).json()) as FotosExistentes;
}

export async function enviarFoto(destino: DestinoDaFoto, arquivo: File): Promise<void> {
  await pedir(caminhoDaFoto(destino), {
    method: "PUT",
    headers: { "Content-Type": arquivo.type },
    body: arquivo,
  });
}

export async function apagarFoto(destino: DestinoDaFoto): Promise<void> {
  await pedir(caminhoDaFoto(destino), { method: "DELETE", body: "{}" });
}
