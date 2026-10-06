"""Carga inicial: o histórico do Notion para dentro do Mii.

Rodado à mão, uma vez, com o export montado só para leitura:

    docker compose run --rm -v /home/cliente/mii-dados:/dados:ro api \\
        python -m app.importar_notion /dados/export-notion.zip

**Sem `--gravar`, só simula.** Lê o export, monta o plano e mostra o
relatório -- com nomes, no terminal de quem roda. Nada é gravado. É o
modo padrão de propósito: uma carga errada no banco é muito mais cara de
desfazer do que uma simulação a mais.

**O export não é limpo, e o importador não finge que é.** Ele traz casos
que só o dono sabe resolver: nomes que só aparecem nas listas das outras,
páginas vazias, nomes que diferem em uma letra do título de uma página.
Cada caso ganha um código (A1, B3, C2...), sempre o mesmo para o mesmo
export, e a decisão entra pelo código:

    ... --decisoes "A1=ajudante,A2=ajudante,B9=fora,C1=mesma" --gravar

Assim a decisão é dada sem escrever nome nenhum fora do export. Enquanto
houver caso sem decisão, `--gravar` recusa: carga pela metade seria pior
que nenhuma.

O formato do export, visto no arquivo real: uma página Markdown por irmã,
**como principal**. Título com o nome; lista de checkboxes com as outras
(marcado = já foi ajudante dela); e uma tabela com quantas partes de cada
tipo ela fez como principal, com célula vazia valendo zero.
"""

import argparse
import collections
import re
import sys
import unicodedata
import zipfile
from collections.abc import Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, NamedTuple

import psycopg

from .config import config
from .pessoas import normalizar_nome, problema_no_nome

# O cabeçalho da tabela do Notion, normalizado, e o nome do tipo no Mii.
# Os nomes não são iguais ("Cultivando Interesse", sem o "o"), e as colunas
# vêm em outra ordem -- por isso o casamento é por nome, e nunca por
# posição. Coluna que não estiver aqui faz a leitura parar com erro: um
# tipo novo no Notion não pode virar uma contagem perdida em silêncio.
TIPOS_DO_NOTION = {
    "iniciando conversas": "Iniciando conversas",
    "cultivando interesse": "Cultivando o interesse",
    "explicando suas crencas": "Explicando suas crenças",
    "fazendo discipulos": "Fazendo discípulos",
}

# Tetos para a leitura do zip. O export real tem 45 páginas e uns
# poucos KB; os tetos ficam muito acima disso e muito abaixo do que
# derrubaria o container. Sem eles, um zip pequeno e muito comprimido
# (uma "bomba de zip") ocuparia centenas de MB de memória ao ser lido --
# a auditoria mediu 443 MB a partir de 200 KB.
MAXIMO_DE_PAGINAS = 1000
MAXIMO_POR_PAGINA = 256 * 1024
MAXIMO_NO_TOTAL = 8 * 1024 * 1024

OPCOES = {
    # "desativada": entra com o histórico, mas fora da escala -- para quem
    # já participou e não participa mais. É o mesmo que desativar pela
    # tela: os pares com ela continuam valendo, e dá para reativar depois.
    # "fora": não entra, e os pares com ela são descartados.
    "A": ("ajudante", "principal", "desativada", "fora"),
    "B": ("principal", "ajudante", "desativada", "fora"),
    "C": ("mesma", "diferente"),
}


# ---------------------------------------------------------------------
# Leitura do export
# ---------------------------------------------------------------------


@dataclass(frozen=True)
class Pagina:
    """Uma página do Notion: uma irmã como principal."""

    titulo: str
    itens: tuple[tuple[bool, str], ...]
    # Cabeçalho da tabela (como veio) e o número; `None` se não há tabela.
    contagem: dict[str, int] | None


def normal(nome: str) -> str:
    """O nome como chave de comparação: sem acento, sem caixa, sem espaço
    sobrando. É o que une "Ágata" e "Agata", e "Irmã  Alfa" e "irmã alfa".
    """
    sem_acento = "".join(
        c
        for c in unicodedata.normalize("NFD", nome.lower())
        if unicodedata.category(c) != "Mn"
    )
    return " ".join(sem_acento.split())


def distancia(a: str, b: str) -> int:
    """Quantas letras é preciso trocar, pôr ou tirar para ir de `a` a `b`
    (distância de Levenshtein). Um é o erro de digitação típico."""
    linha = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        anterior, linha[0] = linha[:], i
        for j, cb in enumerate(b, 1):
            linha[j] = min(
                anterior[j] + 1, linha[j - 1] + 1, anterior[j - 1] + (ca != cb)
            )
    return linha[-1]


def ler(caminho: Path) -> list[Pagina]:
    """Lê as páginas do zip exportado. Não toca em banco nenhum."""
    paginas = []
    with zipfile.ZipFile(caminho) as z:
        arquivos = sorted(
            (info for info in z.infolist() if info.filename.endswith(".md")),
            key=lambda info: info.filename,
        )
        if len(arquivos) > MAXIMO_DE_PAGINAS:
            raise ValueError(f"o export tem mais de {MAXIMO_DE_PAGINAS} páginas")
        lidos = 0
        for posicao, info in enumerate(arquivos, 1):
            # A posição, e nunca o nome do arquivo, em toda mensagem daqui:
            # no export do Notion, o nome do arquivo é o nome da irmã. Até
            # os erros do próprio `zipfile` o citam -- por isso a mensagem
            # original não é repassada.
            try:
                # O tamanho declarado no cabeçalho do zip pode mentir; ler
                # com teto é o que protege de fato.
                with z.open(info) as arquivo:
                    conteudo = arquivo.read(MAXIMO_POR_PAGINA + 1)
            except Exception:
                raise ValueError(f"página {posicao} do export ilegível") from None
            lidos += len(conteudo)
            if len(conteudo) > MAXIMO_POR_PAGINA or lidos > MAXIMO_NO_TOTAL:
                raise ValueError(f"página {posicao} do export grande demais")
            try:
                paginas.append(_pagina(conteudo.decode("utf-8")))
            except UnicodeDecodeError:
                raise ValueError(f"página {posicao} do export não é UTF-8") from None
            except ValueError as erro:
                # Estas mensagens são nossas, e nenhuma leva nome.
                raise ValueError(f"página {posicao} do export: {erro}") from None
    return paginas


def _pagina(texto: str) -> Pagina:
    linhas = texto.splitlines()
    if not linhas or not linhas[0].startswith("# "):
        raise ValueError("página do export sem título")
    titulo = linhas[0][2:].strip()

    itens = tuple(
        (linha.startswith("- [x]"), linha.split("]", 1)[1].strip())
        for linha in linhas
        if re.match(r"^- \[[ x]\]", linha)
    )

    tabela = [linha for linha in linhas if linha.startswith("|")]
    contagem = None
    if len(tabela) >= 3:
        cabecalho = [
            c.strip().strip("*").strip() for c in tabela[0].strip("|").split("|")
        ]
        valores = [c.strip() for c in tabela[2].strip("|").split("|")]
        contagem = {}
        for coluna, valor in zip(cabecalho, valores, strict=True):
            if valor and not valor.isdigit():
                raise ValueError("contagem não numérica")
            contagem[coluna] = int(valor) if valor else 0

    return Pagina(titulo=titulo, itens=itens, contagem=contagem)


# ---------------------------------------------------------------------
# O plano: o que seria gravado, e o que precisa de decisão
# ---------------------------------------------------------------------


@dataclass(frozen=True)
class Caso:
    codigo: str
    descricao: str


class PessoaDoPlano(NamedTuple):
    nome: str
    so_ajudante: bool
    ativa: bool = True


def _pessoa_pela_escolha(nome: str, escolha: str) -> PessoaDoPlano:
    return PessoaDoPlano(
        nome=nome, so_ajudante=escolha == "ajudante", ativa=escolha != "desativada"
    )


@dataclass(frozen=True)
class Aviso:
    com_nomes: str
    sem_nomes: str


@dataclass
class Plano:
    # chave normalizada -> como a pessoa será gravada
    pessoas: dict[str, PessoaDoPlano] = field(default_factory=dict)
    # (principal, ajudante), pelas chaves
    pares: set[tuple[str, str]] = field(default_factory=set)
    # (pessoa, nome do tipo no Mii) -> quantidade, só as maiores que zero
    contagens: dict[tuple[str, str], int] = field(default_factory=dict)
    casos: list[Caso] = field(default_factory=list)
    pendentes: list[str] = field(default_factory=list)
    # Cada aviso nasce com as duas versões: com nomes, para o dono, e sem,
    # para o `--sem-nomes`. Mascarar depois, com uma expressão regular,
    # falharia no primeiro nome com apóstrofo -- a primeira versão fazia
    # isso, e a revisão pegou.
    avisos: list[Aviso] = field(default_factory=list)


def planejar(paginas: Sequence[Pagina], decisoes: dict[str, str]) -> Plano:
    """Monta o plano de carga a partir das páginas e das decisões dadas.

    Os códigos dos casos são estáveis: a mesma entrada sempre produz os
    mesmos códigos, na mesma ordem. É isso que permite decidir pela
    simulação e gravar depois, com os mesmos códigos.
    """
    plano = Plano()
    titulos = {normal(p.titulo): p.titulo for p in paginas}
    if len(titulos) != len(paginas):
        raise ValueError("duas páginas com o mesmo nome no export")

    grafia: dict[str, str] = {}
    marcacoes: collections.Counter[str] = collections.Counter()
    listas: collections.Counter[str] = collections.Counter()
    for pagina in paginas:
        for marcado, nome in pagina.itens:
            grafia.setdefault(normal(nome), nome)
            listas[normal(nome)] += 1
            marcacoes[normal(nome)] += marcado

    sem_pagina = sorted(n for n in listas if n not in titulos)
    quase = sorted((n, t) for n in sem_pagina for t in titulos if distancia(n, t) == 1)
    suspeitos = {n for n, _ in quase}

    def decidir(codigo: str, descricao: str) -> str | None:
        plano.casos.append(Caso(codigo, descricao))
        escolha = decisoes.get(codigo)
        if escolha not in OPCOES[codigo[0]]:
            plano.pendentes.append(codigo)
            return None
        return escolha

    # C primeiro, porque decide quem é quem: "mesma" faz o nome da lista
    # virar a pessoa da página; "diferente" faz dele outra pessoa, só
    # ajudante, porque ela não tem página -- a mesma regra do grupo A.
    #
    # "Diferente" não empurra o nome para o grupo A de propósito: isso
    # renumeraria os códigos A conforme a resposta dada em C, e os códigos
    # anotados na simulação deixariam de valer na gravação.
    apelido: dict[str, str] = {}
    separados: list[str] = []
    for i, (n, t) in enumerate(quase, 1):
        escolha = decidir(f"C{i}", f"na lista: {grafia[n]}  |  página: {titulos[t]}")
        if escolha == "mesma":
            apelido[n] = t
        elif escolha == "diferente":
            separados.append(n)

    vazias = sorted(p.titulo for p in paginas if not p.itens)
    fora: set[str] = set()

    for pagina in paginas:
        chave = normal(pagina.titulo)
        escolha_b = "principal"
        if pagina.titulo in vazias:
            codigo = f"B{vazias.index(pagina.titulo) + 1}"
            escolha = decidir(
                codigo,
                f"{pagina.titulo}  -- página vazia, em {listas[chave]} listas das "
                f"outras, marcada {marcacoes[chave]} vez(es)",
            )
            if escolha == "fora":
                fora.add(chave)
                continue
            escolha_b = escolha or "principal"
        plano.pessoas[chave] = _pessoa_pela_escolha(pagina.titulo, escolha_b)

    for n in separados:
        plano.pessoas[n] = PessoaDoPlano(grafia[n], so_ajudante=True)

    candidatas = [n for n in sem_pagina if n not in suspeitos]
    for i, n in enumerate(candidatas, 1):
        escolha = decidir(
            f"A{i}",
            f"{grafia[n]}  -- sem página, em {listas[n]} listas, "
            f"marcada {marcacoes[n]} vez(es)",
        )
        if escolha == "fora":
            fora.add(n)
        elif escolha is not None:
            plano.pessoas[n] = _pessoa_pela_escolha(grafia[n], escolha)

    # Os casos saem na ordem dos códigos, que é a ordem em que o dono lê.
    plano.casos.sort(key=lambda c: (c.codigo[0], int(c.codigo[1:])))
    plano.pendentes.sort(key=lambda c: (c[0], int(c[1:])))

    ignorados_fora = 0
    for pagina in paginas:
        principal = normal(pagina.titulo)
        if principal in fora:
            continue
        for marcado, nome in pagina.itens:
            if not marcado:
                continue
            ajudante = apelido.get(normal(nome), normal(nome))
            if ajudante == principal:
                plano.avisos.append(
                    Aviso(
                        f"a página de {pagina.titulo} marca a própria irmã; ignorado",
                        "uma página marca a própria irmã; ignorado",
                    )
                )
                continue
            if ajudante in fora:
                ignorados_fora += 1
                continue
            plano.pares.add((principal, ajudante))

        if pagina.contagem:
            for coluna, quantidade in pagina.contagem.items():
                tipo = TIPOS_DO_NOTION.get(normal(coluna))
                if tipo is None:
                    raise ValueError(
                        f"coluna de tipo desconhecida no export: {coluna!r}"
                    )
                if quantidade > 0:
                    plano.contagens[(principal, tipo)] = quantidade

    if ignorados_fora:
        texto = f"{ignorados_fora} par(es) com quem ficou de fora não entram"
        plano.avisos.append(Aviso(texto, texto))
    unificadas = sum(1 for n in grafia if n in titulos and grafia[n] != titulos[n])
    if unificadas:
        texto = (
            f"{unificadas} nome(s) escrito(s) com outro acento ou caixa nas "
            "listas; unido(s) à página"
        )
        plano.avisos.append(Aviso(texto, texto))

    # Decisão dada com erro de digitação não pode passar calada: o caso
    # continuaria pendente e o dono só descobriria ao tentar gravar.
    # Códigos e opções não são dado pessoal; podem sair nos dois modos.
    codigos = {c.codigo for c in plano.casos}
    for codigo, escolha in sorted(decisoes.items()):
        if codigo not in codigos:
            texto = f"a decisão {codigo}={escolha} não corresponde a caso nenhum"
        elif escolha not in OPCOES[codigo[0]]:
            texto = (
                f"a decisão {codigo}={escolha} tem opção inválida; "
                f"use {', '.join(OPCOES[codigo[0]])}"
            )
        else:
            continue
        plano.avisos.append(Aviso(texto, texto))

    # Todo nome do export segue a mesma regra do cadastro pela tela --
    # todos, e não só os que viram pessoa, porque os outros também saem no
    # relatório, e um escape de terminal num nome mexeria na tela de quem
    # roda. Sem isto, a carga gravaria o que a API recusaria.
    #
    # Conferido já normalizado, como a API faz: um título feito só de
    # espaço não separável não é vazio para o `problema_no_nome`, mas vira
    # vazio no INSERT, e cairia no CHECK do banco no meio da gravação.
    todos = set(titulos.values()) | set(grafia.values())
    invalidos = sum(1 for nome in todos if problema_no_nome(normalizar_nome(nome)))
    if invalidos:
        raise ValueError(
            f"{invalidos} nome(s) do export vazio(s), longo(s) demais ou com "
            "caractere invisível; corrija no Notion e exporte de novo"
        )
    return plano


# ---------------------------------------------------------------------
# A gravação
# ---------------------------------------------------------------------


class ImportacaoRepetida(RuntimeError):
    """O histórico importado já tem linhas: a carga já foi feita."""


@dataclass(frozen=True)
class Resultado:
    criadas: int
    reaproveitadas: int
    pares: int
    contagens: int


class ReaproveitamentoNaoConfirmado(ValueError):
    """Há pessoas no export que já estão cadastradas, e ninguém confirmou."""


def gravar(
    plano: Plano, conexao: psycopg.Connection[Any], reaproveitar: bool = False
) -> Resultado:
    """Grava o plano numa transação só. Tudo ou nada.

    **Uma vez só.** Se o histórico importado já tem linhas, recusa. Rodar
    duas vezes somaria as contagens em dobro -- e "desfazer a primeira
    carga" não é algo que se queira descobrir como fazer com o sistema em
    uso.

    **Pessoa que já existe é reaproveitada**, pelo nome normalizado, e não
    é alterada: se o dono já cadastrou alguém à mão antes da carga, o
    cadastro dele vale mais que o palpite do importador. Mas só com
    `reaproveitar=True`: juntar por nome parecido é uma decisão ("Irmã Ágata Teste"
    e "Irmã Agata Teste" podem ser duas pessoas), e o importador não a toma
    sozinho. Sem a confirmação, ele recusa e diz quantas coincidiram.

    Quem pode ser principal ganha os tipos de parte ativos -- o Notion não
    diz quais cada uma faz, e a decisão do dono foi marcar todos e
    desmarcar depois o que não se aplica.

    **Esta função não confirma a transação.** Quem confirma é quem abriu a
    conexão: o `main`, ao sair sem erro do `with psycopg.connect(...)`.
    Receber a conexão pronta é o que deixa os testes rodarem a carga numa
    transação que eles mesmos desfazem.
    """
    if plano.pendentes:
        raise ValueError(f"casos sem decisão: {', '.join(plano.pendentes)}")

    with conexao.cursor() as cursor:
        # Duas cargas ao mesmo tempo veriam as duas tabelas vazias. A trava
        # faz a segunda esperar a primeira terminar -- e então ver que a
        # carga já foi feita.
        cursor.execute("LOCK TABLE historico_importado_par IN EXCLUSIVE MODE")
        cursor.execute(
            "SELECT (SELECT count(*) FROM historico_importado_par)"
            " + (SELECT count(*) FROM historico_importado_contagem)"
        )
        linha = cursor.fetchone()
        if linha is not None and linha[0] > 0:
            raise ImportacaoRepetida("o histórico do Notion já foi importado")

        # Só as partes de irmãs: o Notion é das irmãs, e a importação dá a
        # cada uma as partes que ela pode fazer. Desde a Parte 20, "ativa"
        # inclui a Leitura e o Discurso, que são de irmãos.
        cursor.execute("SELECT id, nome FROM tipo_de_parte WHERE ativo AND para_irmas")
        tipos = {nome: int(id_) for id_, nome in cursor.fetchall()}
        # Nome de tipo não é dado pessoal: aqui ele pode, e deve, aparecer.
        faltando = sorted(set(TIPOS_DO_NOTION.values()) - tipos.keys())
        if faltando:
            raise ValueError(
                "tipo(s) de parte não encontrado(s) ou inativo(s): "
                + ", ".join(faltando)
            )

        cursor.execute("SELECT id, nome FROM pessoa")
        existentes: dict[str, int] = {}
        repetidas: set[str] = set()
        for id_, nome in cursor.fetchall():
            if normal(nome) in existentes:
                repetidas.add(normal(nome))
            existentes[normal(nome)] = int(id_)
        # Homônimas cadastradas à mão são permitidas -- o nome não é único
        # de propósito. Elas só atrapalham se a carga precisar escolher
        # entre as duas.
        coincidem = existentes.keys() & plano.pessoas.keys()
        if coincidem and not reaproveitar:
            raise ReaproveitamentoNaoConfirmado(
                f"{len(coincidem)} pessoa(s) do export já estão cadastradas; "
                "confira no Mii e rode de novo com --reaproveitar"
            )
        ambiguas = repetidas & plano.pessoas.keys()
        if ambiguas:
            raise ValueError(
                f"{len(ambiguas)} nome(s) do export batem com duas pessoas já "
                "cadastradas; resolva à mão antes da carga"
            )

        ids: dict[str, int] = {}
        criadas = 0
        for chave, (nome, so_ajudante, ativa) in plano.pessoas.items():
            if chave in existentes:
                ids[chave] = existentes[chave]
                continue
            cursor.execute(
                "INSERT INTO pessoa (nome, so_ajudante, ativa)"
                " VALUES (%s, %s, %s) RETURNING id",
                (normalizar_nome(nome), so_ajudante, ativa),
            )
            criada = cursor.fetchone()
            if criada is None:  # não acontece com RETURNING, mas o tipo permite
                raise RuntimeError("o INSERT não devolveu o id")
            ids[chave] = int(criada[0])
            criadas += 1
            if not so_ajudante:
                cursor.executemany(
                    "INSERT INTO pessoa_pode_fazer (pessoa_id, tipo_de_parte_id)"
                    " VALUES (%s, %s)",
                    [(ids[chave], tipo) for tipo in sorted(tipos.values())],
                )

        cursor.executemany(
            "INSERT INTO historico_importado_par (principal_id, ajudante_id)"
            " VALUES (%s, %s)",
            sorted((ids[p], ids[a]) for p, a in plano.pares),
        )
        cursor.executemany(
            "INSERT INTO historico_importado_contagem"
            " (pessoa_id, tipo_de_parte_id, quantidade) VALUES (%s, %s, %s)",
            sorted(
                (ids[pessoa], tipos[tipo], quantidade)
                for (pessoa, tipo), quantidade in plano.contagens.items()
            ),
        )

    return Resultado(
        criadas=criadas,
        reaproveitadas=len(plano.pessoas) - criadas,
        pares=len(plano.pares),
        contagens=len(plano.contagens),
    )


# ---------------------------------------------------------------------
# O comando
# ---------------------------------------------------------------------


def ler_decisoes(texto: str) -> dict[str, str]:
    """ "A1=ajudante, B9=fora" -> {"A1": "ajudante", "B9": "fora"}."""
    decisoes = {}
    for pedaco in filter(None, (p.strip() for p in texto.split(","))):
        codigo, sinal, escolha = pedaco.partition("=")
        if not sinal:
            raise ValueError(f"decisão sem '=': {pedaco!r}")
        decisoes[codigo.strip().upper()] = escolha.strip().lower()
    return decisoes


def relatorio(plano: Plano, com_nomes: bool) -> str:
    so_ajudantes = sum(1 for p in plano.pessoas.values() if p.so_ajudante)
    desativadas = sum(1 for p in plano.pessoas.values() if not p.ativa)
    linhas = [
        "",
        f"Pessoas: {len(plano.pessoas)} ({so_ajudantes} só ajudante, "
        f"{desativadas} desativada(s))",
        f"Pares (principal -> ajudante): {len(plano.pares)}",
        f"Contagens por tipo: {len(plano.contagens)}, "
        f"somando {sum(plano.contagens.values())} partes",
        "",
    ]
    titulos = {
        "A": (
            "A. Só nas listas das outras, sem página "
            "(opções: ajudante, principal, desativada, fora)"
        ),
        "B": "B. Páginas vazias (opções: principal, ajudante, desativada, fora)",
        "C": "C. Diferem em uma letra de uma página (opções: mesma, diferente)",
    }
    for grupo, titulo in titulos.items():
        casos = [c for c in plano.casos if c.codigo[0] == grupo]
        if not casos:
            continue
        linhas.append(titulo)
        for caso in casos:
            marca = "  (sem decisão)" if caso.codigo in plano.pendentes else ""
            texto = caso.descricao if com_nomes else "<nome oculto>"
            linhas.append(f"   {caso.codigo}. {texto}{marca}")
        linhas.append("")
    for aviso in plano.avisos:
        linhas.append(f"Aviso: {aviso.com_nomes if com_nomes else aviso.sem_nomes}")
    return "\n".join(linhas)


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Importa o histórico do Notion.")
    parser.add_argument("export", type=Path, help="o .zip exportado do Notion")
    parser.add_argument("--decisoes", default="", help='ex.: "A1=ajudante,C1=mesma"')
    parser.add_argument("--gravar", action="store_true", help="grava de verdade")
    parser.add_argument(
        "--sem-nomes", action="store_true", help="relatório só com números"
    )
    parser.add_argument(
        "--reaproveitar",
        action="store_true",
        help="une ao cadastro quem já existir no Mii com o mesmo nome",
    )
    args = parser.parse_args(argv)

    try:
        plano = planejar(ler(args.export), ler_decisoes(args.decisoes))
    except (ValueError, OSError, zipfile.BadZipFile) as erro:
        print(f"Não foi possível ler o export: {erro}", file=sys.stderr)
        return 1

    print(relatorio(plano, com_nomes=not args.sem_nomes))

    if not args.gravar:
        print("Simulação: nada foi gravado. Use --gravar para gravar.")
        return 0
    if plano.pendentes:
        print(f"Faltam decisões: {', '.join(plano.pendentes)}", file=sys.stderr)
        return 2

    try:
        with psycopg.connect(config.banco_url, connect_timeout=5) as conexao:
            resultado = gravar(plano, conexao, reaproveitar=args.reaproveitar)
    except (ImportacaoRepetida, ValueError) as erro:
        # As mensagens destes dois erros não levam nome de ninguém.
        print(f"\n{erro}. Nada foi gravado.", file=sys.stderr)
        return 1
    except Exception as erro:
        # Só o tipo, nunca a mensagem: a do psycopg pode conter a URL de
        # conexão, com a senha do banco. O mesmo cuidado do criar_usuario.
        print(
            f"\nFalha ao gravar ({type(erro).__name__}). Nada foi gravado.",
            file=sys.stderr,
        )
        return 1

    print(
        f"\nGravado: {resultado.criadas} pessoa(s) criada(s), "
        f"{resultado.reaproveitadas} reaproveitada(s), "
        f"{resultado.pares} par(es), {resultado.contagens} contagem(ns)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())


def apagar_da_pessoa(cursor: psycopg.Cursor[Any], pessoa_id: int) -> None:
    """Tira da carga do Notion o que é da pessoa, quando ela é apagada.

    Quem chama é `pessoas.apagar`, na mesma transação. O histórico importado só é
    escrito por este arquivo; apagar a pessoa é a única outra escrita, e mora aqui.
    """
    cursor.execute(
        "DELETE FROM historico_importado_par"
        " WHERE principal_id = %(id)s OR ajudante_id = %(id)s",
        {"id": pessoa_id},
    )
    cursor.execute(
        "DELETE FROM historico_importado_contagem WHERE pessoa_id = %(id)s",
        {"id": pessoa_id},
    )
