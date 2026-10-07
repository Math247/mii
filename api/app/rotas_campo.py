"""As rotas do campo: a fila dos territórios e o que cada saída tem em mãos.

- `GET /api/campo`: o que está em mãos e a fila dos territórios, do feito há
  mais tempo ao feito há menos. Qualquer sessão.
- `GET /api/campo/proposta?saida=`: o território proposto para uma saída.
- `GET /api/campo/propostas?saidas=`: um território para cada vaga pedida (o
  Preencher); a mesma saída repetida pede mais de um.
- `GET /api/campo/relatorio?inicio=&fim=`: o que cada território teve no
  período (quem fez, quando pegou, quando entregou). Qualquer sessão.
- `POST /api/campo/feitos`: o dirigente terminou um território.
- `PUT` e `DELETE /api/campo/feitos/{id}`: corrige ou apaga um território já
  registrado.
- `POST /api/campo/visita` e `/visita/encerrar`: liga e desliga a semana da visita do
  superintendente (ADR 0012).
- `POST /api/campo/atribuicoes`: dá um território a uma saída (substituindo o
  que ela tinha, trocando só um, ou acrescentando: `no_lugar_de`, `acrescentar`).
- `PUT` e `DELETE /api/campo/sem-saida/{data}/{posicao}`: marca ou desmarca que a
  saída não acontece naquela semana.

Gravar: administrador e CSRF. Nada vai para cache. O sistema propõe e
sinaliza; as recusas (`409`) são só para o que não faz sentido (território
já registrado na data) ou para uma pergunta que a tela precisa fazer (a
troca).
"""

import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status
from pydantic import BaseModel, Field, model_validator
from pydantic_core import PydanticCustomError

from . import campanha, campo, visita
from .dependencias import ExigeCsrf, ExigeEscritaDoTerritorio, UsuarioAtual
from .respostas import recusa
from .territorios import NaoEDirigente, TerritorioInvalido


def _sem_cache(resposta: Response) -> None:
    resposta.headers["Cache-Control"] = "no-store"


roteador = APIRouter(
    prefix="/api/campo", tags=["campo"], dependencies=[Depends(_sem_cache)]
)

PRIMEIRA_DATA = datetime.date(2000, 1, 1)
ULTIMA_DATA = datetime.date(2100, 12, 31)
Data = Annotated[datetime.date, Field(ge=PRIMEIRA_DATA, le=ULTIMA_DATA)]


class AtribuicaoResposta(BaseModel):
    id: int
    territorio_id: int
    # Vazio: o território é da saída, de quem dirigir nela.
    dirigente_id: int | None
    dia_da_semana: int
    posicao: int
    # Vazio nas de antes de a saída virar cadastro.
    saida_id: int | None
    inicio: datetime.date


class NaFilaResposta(BaseModel):
    territorio_id: int
    # Vazio: nunca foi feito.
    ultima_vez: datetime.date | None
    # O dia da semana em que está em mãos agora, se está.
    em_maos_no_dia: int | None


class CampanhaResposta(BaseModel):
    nome: str | None
    inicio: datetime.date
    fim_previsto: datetime.date


class SemSaidaResposta(BaseModel):
    data: datetime.date
    posicao: int


class VisitaResposta(BaseModel):
    id: int
    superintendente_id: int
    superintendente_nome: str
    inicio: datetime.date


class SuperintendenteResposta(BaseModel):
    id: int
    nome: str


class EstadoResposta(BaseModel):
    campanha: CampanhaResposta | None
    # A semana da visita do superintendente, se está ligada.
    visita: VisitaResposta | None
    # O irmão marcado como superintendente de circuito: quem dirige a visita.
    superintendente: SuperintendenteResposta | None
    # Tudo o que está em mãos agora.
    atribuicoes: list[AtribuicaoResposta]
    # Todos os territórios ativos, do feito há mais tempo ao feito há menos.
    fila: list[NaFilaResposta]
    # Os lugares marcados "sem saída nesta semana" (da última semana em diante).
    sem_saida: list[SemSaidaResposta]
    # O que está pausado para a visita (aberto, mas o campo o ignora até ela acabar).
    pausadas: list[AtribuicaoResposta]


@roteador.get("")
def ver(_: UsuarioAtual) -> EstadoResposta:
    e = campo.estado()
    c = campanha.atual()
    v = visita.atual()
    sup = visita.superintendente()
    return EstadoResposta(
        visita=None
        if v is None
        else VisitaResposta(
            id=v.id,
            superintendente_id=v.superintendente_id,
            superintendente_nome=v.superintendente_nome,
            inicio=v.inicio,
        ),
        superintendente=None
        if sup is None
        else SuperintendenteResposta(id=sup.id, nome=sup.nome),
        campanha=None
        if c is None
        else CampanhaResposta(
            nome=c.nome, inicio=c.inicio, fim_previsto=c.fim_previsto
        ),
        atribuicoes=[
            AtribuicaoResposta(
                id=a.id,
                territorio_id=a.territorio_id,
                dirigente_id=a.dirigente_id,
                dia_da_semana=a.dia_da_semana,
                posicao=a.posicao,
                saida_id=a.saida_id,
                inicio=a.inicio,
            )
            for a in e.atribuicoes
        ],
        fila=[
            NaFilaResposta(
                territorio_id=n.territorio_id,
                ultima_vez=n.ultima_vez,
                em_maos_no_dia=n.em_maos_no_dia,
            )
            for n in e.fila
        ],
        sem_saida=[SemSaidaResposta(data=d, posicao=p) for d, p in e.sem_saida],
        pausadas=[
            AtribuicaoResposta(
                id=a.id,
                territorio_id=a.territorio_id,
                dirigente_id=a.dirigente_id,
                dia_da_semana=a.dia_da_semana,
                posicao=a.posicao,
                saida_id=a.saida_id,
                inicio=a.inicio,
            )
            for a in e.pausadas
        ],
    )


MotivoDaProposta = campo.Motivo


class PropostaResposta(BaseModel):
    territorio_id: int | None
    motivo: MotivoDaProposta


@roteador.get("/proposta")
def proposta(_: UsuarioAtual, saida: Annotated[int, Query(gt=0)]) -> PropostaResposta:
    try:
        territorio_id, motivo = campo.propor(saida)
    except campo.SaidaInvalida as erro:
        raise recusa("saida_invalida") from erro
    return PropostaResposta(territorio_id=territorio_id, motivo=motivo)


# Seis meses cabem com folga; o limite só impede o pedido sem fim.
MAXIMO_DO_RELATORIO = datetime.timedelta(days=366)


class VezFeitaResposta(BaseModel):
    id: int
    dirigente_id: int
    # Vazio: o feito não tem atribuição ligada.
    pegou: datetime.date | None
    entregou: datetime.date


class DoRelatorioResposta(BaseModel):
    territorio_id: int
    feitos: list[VezFeitaResposta]
    em_maos_desde: datetime.date | None
    ultima_vez: datetime.date | None


class RelatorioResposta(BaseModel):
    territorios: list[DoRelatorioResposta]


@roteador.get("/relatorio")
def relatorio(_: UsuarioAtual, inicio: Data, fim: Data) -> RelatorioResposta:
    if fim < inicio or fim - inicio > MAXIMO_DO_RELATORIO:
        raise recusa("periodo_invalido")
    return RelatorioResposta(
        territorios=[
            DoRelatorioResposta(
                territorio_id=r.territorio_id,
                feitos=[
                    VezFeitaResposta(
                        id=v.id,
                        dirigente_id=v.dirigente_id,
                        pegou=v.pegou,
                        entregou=v.entregou,
                    )
                    for v in r.feitos
                ],
                em_maos_desde=r.em_maos_desde,
                ultima_vez=r.ultima_vez,
            )
            for r in campo.relatorio(inicio, fim)
        ]
    )


class PropostaDaSaida(BaseModel):
    saida_id: int
    territorio_id: int | None
    motivo: MotivoDaProposta


class PropostasResposta(BaseModel):
    propostas: list[PropostaDaSaida]


@roteador.get("/propostas")
def propostas(
    _: UsuarioAtual,
    saidas: Annotated[
        list[Annotated[int, Field(gt=0)]], Query(min_length=1, max_length=20)
    ],
    reservados: Annotated[
        list[Annotated[int, Field(gt=0)]] | None, Query(max_length=40)
    ] = None,
    excluidos: Annotated[
        list[Annotated[int, Field(gt=0)]] | None, Query(max_length=40)
    ] = None,
) -> PropostasResposta:
    """Um território para cada vaga pedida, sem repetir (o Preencher).

    `saidas` repete o parâmetro (`?saidas=3&saidas=5`), e cada id é uma vaga: a
    mesma saída duas vezes pede dois territórios. Quem pede só as vagas que estão
    vazias é a tela. O que o dono já escolheu e não salvou vai em `reservados`; o
    que não se quer propor agora, como o território que uma saída acabou de
    entregar, vai em `excluidos`. Duas variantes do mesmo lugar (as casas do
    domingo): vale a primeira do pedido, e só as vagas dela entram.
    """
    return PropostasResposta(
        propostas=[
            PropostaDaSaida(saida_id=saida, territorio_id=territorio_id, motivo=motivo)
            for saida, territorio_id, motivo in campo.propor_varios(
                saidas, reservados or (), excluidos or ()
            )
        ]
    )


class NovoFeito(BaseModel):
    territorio_id: int = Field(gt=0)
    data: Data
    dirigente_id: int = Field(gt=0)
    troca: Literal["outro_fica_com_o_meu", "eu_fico_com_o_meu"] | None = None
    # De qual saída o dirigente é; só importa no dia com mais de uma (o domingo).
    saida_id: int | None = Field(default=None, gt=0)
    # O dia em que o dirigente saiu com o território; vazio: não se sabe.
    pegou: Data | None = None
    # Qual atribuição em mãos este feito termina (o "Terminou" do cartão). Com ela,
    # o dia da semana da data não decide o lugar.
    atribuicao_id: int | None = Field(default=None, gt=0)


class Precisa(BaseModel):
    dirigente_id: int | None
    dia_da_semana: int


class FeitoRegistrado(BaseModel):
    precisam_de_territorio: list[Precisa]


@roteador.post("/feitos", status_code=status.HTTP_201_CREATED)
def feito(
    dados: NovoFeito, _: ExigeEscritaDoTerritorio, __: ExigeCsrf
) -> FeitoRegistrado:
    try:
        r = campo.registrar_feito(
            dados.territorio_id,
            dados.data,
            dados.dirigente_id,
            dados.troca,
            dados.saida_id,
            dados.pegou,
            dados.atribuicao_id,
        )
    except campo.PegouDepoisDeEntregar as erro:
        raise recusa("pegou_depois_de_entregar") from erro
    except campo.AtribuicaoInvalida as erro:
        raise recusa("atribuicao_invalida") from erro
    except campo.SaidaInvalida as erro:
        raise recusa("saida_invalida") from erro
    except TerritorioInvalido as erro:
        raise recusa("territorio_invalido") from erro
    except NaoEDirigente as erro:
        raise recusa("nao_e_dirigente") from erro
    except campo.JaFeito as erro:
        raise recusa("ja_feito", status.HTTP_409_CONFLICT) from erro
    except campo.TrocaPendente as erro:
        # A tela pergunta o que fazer e repete o pedido com a escolha.
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "codigo": "troca_pendente",
                "com_dirigente": erro.com_dirigente,
                "com_dia": erro.com_dia,
                "deixou": erro.deixou,
            },
            headers={"Cache-Control": "no-store"},
        ) from erro
    return FeitoRegistrado(
        precisam_de_territorio=[
            Precisa(dirigente_id=d, dia_da_semana=dia) for d, dia in r.precisam
        ],
    )


class FeitoCorrigido(BaseModel):
    """O registro inteiro como deve ficar. `pegou` vazio: não se sabe quando pegou."""

    data: Data
    dirigente_id: int = Field(gt=0)
    pegou: Data | None = None


@roteador.put("/feitos/{feito_id}", status_code=status.HTTP_204_NO_CONTENT)
def corrigir_feito(
    feito_id: Annotated[int, Path(gt=0)],
    dados: FeitoCorrigido,
    _: ExigeEscritaDoTerritorio,
    __: ExigeCsrf,
) -> None:
    try:
        campo.corrigir_feito(feito_id, dados.data, dados.dirigente_id, dados.pegou)
    except campo.FeitoInexistente as erro:
        raise recusa("feito_inexistente", status.HTTP_404_NOT_FOUND) from erro
    except campo.PegouDepoisDeEntregar as erro:
        raise recusa("pegou_depois_de_entregar") from erro
    except NaoEDirigente as erro:
        raise recusa("nao_e_dirigente") from erro
    except campo.JaFeito as erro:
        raise recusa("ja_feito", status.HTTP_409_CONFLICT) from erro


@roteador.delete("/feitos/{feito_id}", status_code=status.HTTP_204_NO_CONTENT)
def apagar_feito(
    feito_id: Annotated[int, Path(gt=0)], _: ExigeEscritaDoTerritorio, __: ExigeCsrf
) -> None:
    try:
        campo.apagar_feito(feito_id)
    except campo.FeitoInexistente as erro:
        raise recusa("feito_inexistente", status.HTTP_404_NOT_FOUND) from erro


class NovaAtribuicao(BaseModel):
    # Sem dirigente: o território é sempre da saída (de quem dirigir nela).
    saida_id: int = Field(gt=0)
    territorio_id: int = Field(gt=0)
    data: Data
    # Sem nenhum dos dois, substitui tudo o que o lugar tinha (a troca de casa).
    # `no_lugar_de`: o id da atribuição aberta, deste lugar, que sai; as outras ficam.
    # `acrescentar`: nada sai, e o lugar ganha mais um (o sábado com dois).
    no_lugar_de: int | None = Field(default=None, gt=0)
    acrescentar: bool = False

    @model_validator(mode="after")
    def _um_modo_so(self) -> "NovaAtribuicao":
        if self.no_lugar_de is not None and self.acrescentar:
            raise PydanticCustomError(
                "modo_da_atribuicao", "no_lugar_de e acrescentar não valem juntos"
            )
        return self


class AtribuicaoFeita(BaseModel):
    # A atribuição que nasceu.
    id: int
    avisos: list[str]


@roteador.post("/atribuicoes", status_code=status.HTTP_201_CREATED)
def atribuir(
    dados: NovaAtribuicao, _: ExigeEscritaDoTerritorio, __: ExigeCsrf
) -> AtribuicaoFeita:
    try:
        r = campo.atribuir(
            dados.saida_id,
            dados.territorio_id,
            dados.data,
            no_lugar_de=dados.no_lugar_de,
            acrescentar=dados.acrescentar,
        )
    except TerritorioInvalido as erro:
        raise recusa("territorio_invalido") from erro
    except campo.SaidaInvalida as erro:
        raise recusa("saida_invalida") from erro
    except campo.AtribuicaoInvalida as erro:
        raise recusa("atribuicao_invalida") from erro
    return AtribuicaoFeita(id=r.id, avisos=r.avisos)


@roteador.put("/sem-saida/{data}/{posicao}", status_code=status.HTTP_204_NO_CONTENT)
def marcar_sem_saida(
    data: Annotated[datetime.date, Path(ge=PRIMEIRA_DATA, le=ULTIMA_DATA)],
    posicao: Annotated[int, Path(ge=1, le=9)],
    _: ExigeEscritaDoTerritorio,
    __: ExigeCsrf,
) -> None:
    """Marca que esta saída não acontece na semana (o domingo do morro)."""
    try:
        campo.marcar_sem_saida(data, posicao)
    except campo.SaidaInvalida as erro:
        raise recusa("saida_invalida") from erro


@roteador.delete("/sem-saida/{data}/{posicao}", status_code=status.HTTP_204_NO_CONTENT)
def desmarcar_sem_saida(
    data: Annotated[datetime.date, Path(ge=PRIMEIRA_DATA, le=ULTIMA_DATA)],
    posicao: Annotated[int, Path(ge=1, le=9)],
    _: ExigeEscritaDoTerritorio,
    __: ExigeCsrf,
) -> None:
    campo.desmarcar_sem_saida(data, posicao)


# ---------------------------------------------------------------------
# Campanha
# ---------------------------------------------------------------------

roteador_da_campanha = APIRouter(
    prefix="/api/campanha", tags=["campo"], dependencies=[Depends(_sem_cache)]
)


class NovaCampanha(BaseModel):
    inicio: Data
    fim_previsto: Data
    nome: str | None = Field(default=None, max_length=80)

    @model_validator(mode="after")
    def _fim_depois_do_inicio(self) -> "NovaCampanha":
        if self.fim_previsto <= self.inicio:
            raise PydanticCustomError(
                "fim_antes_do_inicio", "o fim precisa ser depois do início"
            )
        # Um ou dois meses; folga até 4 para erro de digitação não virar ano.
        if (self.fim_previsto - self.inicio).days > 125:
            raise PydanticCustomError(
                "campanha_longa_demais", "uma campanha dura um ou dois meses"
            )
        self.nome = (self.nome or "").strip() or None
        return self


@roteador_da_campanha.post("", status_code=status.HTTP_201_CREATED)
def iniciar_campanha(
    dados: NovaCampanha, _: ExigeEscritaDoTerritorio, __: ExigeCsrf
) -> None:
    try:
        campanha.iniciar(dados.inicio, dados.fim_previsto, dados.nome)
    except campanha.CampanhaEmAndamento as erro:
        raise recusa("campanha_em_andamento", status.HTTP_409_CONFLICT) from erro


class EncerramentoDaCampanha(BaseModel):
    data: Data


@roteador_da_campanha.post("/encerrar", status_code=status.HTTP_204_NO_CONTENT)
def encerrar_campanha(
    dados: EncerramentoDaCampanha, _: ExigeEscritaDoTerritorio, __: ExigeCsrf
) -> None:
    try:
        campanha.encerrar(dados.data)
    except campanha.SemCampanha as erro:
        raise recusa("sem_campanha", status.HTTP_409_CONFLICT) from erro


roteador_da_visita = APIRouter(
    prefix="/api/campo/visita", tags=["campo"], dependencies=[Depends(_sem_cache)]
)


class NovaVisita(BaseModel):
    inicio: Data
    # O que está em mãos fica pausado até a visita acabar. Sem isso, a tela já
    # terminou tudo, e sobrar território em mãos é recusado.
    pausar: bool = False


@roteador_da_visita.post("", status_code=status.HTTP_201_CREATED)
def iniciar_visita(
    dados: NovaVisita, _: ExigeEscritaDoTerritorio, __: ExigeCsrf
) -> None:
    try:
        visita.iniciar(dados.inicio, dados.pausar)
    except visita.VisitaEmAndamento as erro:
        raise recusa("visita_em_andamento", status.HTTP_409_CONFLICT) from erro
    except visita.AindaHaEmMaos as erro:
        raise recusa("ainda_ha_em_maos", status.HTTP_409_CONFLICT) from erro
    except visita.SemSuperintendente as erro:
        raise recusa("sem_superintendente", status.HTTP_409_CONFLICT) from erro


class EncerramentoDaVisita(BaseModel):
    data: Data


@roteador_da_visita.post("/encerrar", status_code=status.HTTP_204_NO_CONTENT)
def encerrar_visita(
    dados: EncerramentoDaVisita, _: ExigeEscritaDoTerritorio, __: ExigeCsrf
) -> None:
    try:
        visita.encerrar(dados.data)
    except visita.SemVisita as erro:
        raise recusa("sem_visita", status.HTTP_409_CONFLICT) from erro
