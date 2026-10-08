"""As regras do rodízio: a fila e a sugestão de duplas.

Tudo aqui é **calculado** do histórico, e nada é guardado. A fila não é
uma tabela: é o histórico ordenado por quem fez parte há mais tempo, com
quem nunca fez na frente. Por isso cadastrar uma irmã nova é inserir uma
linha em `pessoa`, e só -- ela entra no topo da fila sozinha.

As regras cedem numa ordem, decidida com o dono (CLAUDE.md, "A ordem em
que as regras cedem"):

1. **Nunca repetir o par na mesma direção.** A principal com a ajudante
   B e B principal com A são pares diferentes. A sugestão só quebra esta
   regra no beco sem saída, e então sinaliza.
2. **Rodízio.** Quem fez parte há mais tempo vai primeiro. Cede para a
   regra 1: se o par já aconteceu, a sugestão pula para a seguinte.
3. **Alternar principal e ajudante.** É preferência, não proibição.

**A dupla invertida fica para quando não houver outra.** A regra 1 sozinha
deixa B principal com A logo depois de A principal com B: as duas fizeram
parte no mesmo dia, ficam lado a lado na fila, e a alternância pede
justamente a troca dos papéis. Então a sugestão prefere, para a do topo,
uma parceira com quem ela nunca fez em **nenhum** sentido. A invertida não
é proibida -- as duas direções precisam acontecer --, só espera; quando
sai, a etiqueta avisa. Esta preferência troca a parceira, nunca a do topo:
o rodízio continua acima dela.

**Como a regra 3 cede para a 2 sem ser ignorada.** O rodízio diz que a
irmã do topo da fila precisa *fazer uma parte* -- não diz em que papel.
Então a sugestão mantém a do topo e escolhe o **papel** dela pela
alternância: quem foi principal da última vez entra como ajudante. A
alternância só decide *quem* entra quando duas irmãs estão na mesma
altura da fila (fizeram a última parte no mesmo dia). Pular a do topo
porque ela foi principal da última vez seria pôr a regra 3 acima da 2.

As funções daqui não abrem conexão: recebem o cadastro e o histórico e
respondem. Só `carregar()` fala com o banco. É isso que deixa testar cada
regra com meia dúzia de linhas, sem banco nenhum.
"""

import datetime
import unicodedata
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from typing import Literal

from . import ausencias, pessoas
from . import partes as cadastro_de_partes
from .banco import conexao
from .designacoes import UltimaParte

Papel = Literal["principal", "ajudante"]

# (principal, ajudante). A ordem da tupla é a direção do par.
Par = tuple[int, int]

# O que a sugestão afrouxou, na ordem em que as etiquetas aparecem na
# tela (docs/design-system.md, "A etiqueta de regra afrouxada"): a regra
# forte primeiro, depois as preferências. A API devolve o código; o texto
# em português é da tela.
Etiqueta = Literal[
    "par_repetido",
    "dupla_invertida",
    "fora_da_ordem",
    "repetiu_principal",
    "repetiu_ajudante",
]

# Quem nunca fez parte não tem data. Para a ordenação, é como se tivesse
# feito no começo dos tempos -- e por isso vai para o topo da fila.
_NUNCA = datetime.date.min

# Um par do rascunho (outra dupla da mesma semana que está sendo montada)
# ainda não aconteceu, mas é o mais recente de todos.
_AGORA = datetime.date.max


@dataclass(frozen=True)
class Feita:
    """Uma designação passada, com só o que as regras usam."""

    data: datetime.date
    principal_id: int
    ajudante_id: int
    # Quem só cobriu a parte de outra irmã: a participação dela não conta
    # para a fila, mas o par conta.
    principal_substituta: bool = False
    ajudante_substituta: bool = False


@dataclass(frozen=True)
class FeitaDeIrmao:
    """Uma parte de irmão passada: quem fez, qual parte, em que data.

    `substituta` diz que ele só cobriu a parte de outro: a fila ignora, como
    nas irmãs.
    """

    data: datetime.date
    pessoa_id: int
    tipo_de_parte_id: int
    substituta: bool = False


@dataclass(frozen=True)
class UltimaNaFila:
    """A última parte de um irmão **numa fila**, e qual parte foi."""

    data: datetime.date
    tipo_de_parte_id: int


@dataclass(frozen=True)
class FilaDeIrmaos:
    """Uma fila dos irmãos: as partes dela e quem a faz, na ordem do rodízio."""

    fila: int
    tipos: tuple[int, ...]
    pessoas: tuple[pessoas.Pessoa, ...]


@dataclass(frozen=True)
class PedidoDeParte:
    """Uma parte da semana como está na tela, antes de sugerir.

    `principal` e `ajudante` são o que o dono já escolheu à mão, se
    escolheu. `evitar` são as duplas que ele já recusou nesta parte, com
    "Outra sugestão".
    """

    # `None` só na parte completa, que volta como está.
    tipo_de_parte_id: int | None
    principal: int | None = None
    ajudante: int | None = None
    evitar: tuple[Par, ...] = ()
    # Parte de irmão: uma pessoa só, em `principal`. `evitar_irmaos` são os
    # que o dono já recusou nesta parte com "Outra sugestão".
    irmao: bool = False
    evitar_irmaos: tuple[int, ...] = ()

    @property
    def completa(self) -> bool:
        if self.irmao:
            return self.principal is not None
        return self.principal is not None and self.ajudante is not None

    @property
    def tipo(self) -> int:
        """O tipo da parte a completar.

        Sem tipo não há como saber quem pode ser principal, e isso é um
        erro de quem chamou -- a rota o recusa com 422. Responder "sem
        dupla" aqui mascararia o erro como resultado, e a tela diria ao
        dono que não há dupla possível por causa de um defeito.
        """
        if self.tipo_de_parte_id is None:
            raise ValueError("a parte a completar precisa do tipo")
        return self.tipo_de_parte_id


@dataclass(frozen=True)
class Sugestao:
    """Uma dupla sugerida e o que foi afrouxado para chegar nela."""

    principal_id: int
    # `None` na sugestão de uma parte de irmão, que é de uma pessoa só.
    ajudante_id: int | None
    etiquetas: tuple[Etiqueta, ...]


class Rodizio:
    """O histórico já digerido para as perguntas das regras.

    Recebe o cadastro inteiro, mas só as **ativas** entram na fila e na
    sugestão. O histórico das desativadas continua valendo: um par que
    aconteceu não deixa de ter acontecido porque uma das duas saiu da
    escala e depois voltou.

    `importados` são os pares que vieram do Notion. Eles contam para a
    regra 1, mas não têm data: não mexem na fila, e no beco sem saída são
    tratados como os mais antigos de todos.
    """

    def __init__(
        self,
        cadastro: Iterable[pessoas.Pessoa],
        designacoes: Iterable[Feita],
        importados: Iterable[Par] = (),
        ausentes: Mapping[int, datetime.date] | None = None,
        *,
        irmaos: Iterable[pessoas.Pessoa] = (),
        partes_dos_irmaos: Iterable[FeitaDeIrmao] = (),
        tipos: Iterable[cadastro_de_partes.TipoDeParte] = (),
        no_mes: Mapping[int, tuple[datetime.date, ...]] | None = None,
    ) -> None:
        cadastro = list(cadastro)
        irmaos = list(irmaos)
        tipos = list(tipos)
        # Quem já tem parte em outra data do mesmo mês do calendário da
        # reunião, com os dias. A sugestão evita; a tela avisa. Não trava.
        self._no_mes = dict(no_mes or {})
        self._tipos = {t.id: t for t in tipos}
        # Quem está ausente na data de referência, com o último dia da
        # ausência. A sugestão não a escolhe; a fila e a tela a mostram.
        self._ausentes = dict(ausentes or {})
        # Todas, ativas ou não: quem o dono escolheu à mão numa semana
        # antiga pode ter sido desativada depois, e a escolha dele vale.
        self._por_id = {p.id: p for p in [*cadastro, *irmaos]}
        self._irmaos = irmaos
        # A última parte de cada irmão em cada fila. As filas são
        # independentes: quem fez a Leitura não sai do lugar na do Discurso.
        self._ultima_na_fila: dict[tuple[int, int], UltimaNaFila] = {}
        for f in sorted(partes_dos_irmaos, key=lambda f: f.data):
            tipo = self._tipos.get(f.tipo_de_parte_id)
            if tipo is not None and not f.substituta:
                self._ultima_na_fila[(tipo.fila, f.pessoa_id)] = UltimaNaFila(
                    f.data, f.tipo_de_parte_id
                )
        self._ultima: dict[int, UltimaParte] = {}
        # A última vez que cada par aconteceu. `None` quando ele só existe
        # no histórico importado, que não sabe datas.
        self._quando: dict[Par, datetime.date | None] = dict.fromkeys(importados)

        for d in sorted(designacoes, key=lambda d: d.data):
            # A substituta não sai do lugar na fila: "já que foi
            # substituição, não é justo retirá-la". A última parte dela
            # continua sendo a anterior -- e, com ela, o papel que conta
            # para a alternância.
            if not d.principal_substituta:
                self._ultima[d.principal_id] = UltimaParte(d.data, "principal")
            if not d.ajudante_substituta:
                self._ultima[d.ajudante_id] = UltimaParte(d.data, "ajudante")
            # O par aconteceu, e conta para a regra 1, substituta ou não.
            self._quando[(d.principal_id, d.ajudante_id)] = d.data

        self._fila = sorted((p for p in cadastro if p.ativa), key=self._chave_de_fila)

    # -----------------------------------------------------------------
    # A fila
    # -----------------------------------------------------------------

    def fila(self) -> list[pessoas.Pessoa]:
        """As ativas, de quem fez parte há mais tempo para a mais recente.

        Quem nunca fez vem primeiro. O empate -- no começo, todas empatam
        -- se desfaz pela ordem alfabética, decidida com o dono por ser
        previsível e fácil de conferir.
        """
        return list(self._fila)

    def ultima(self, pessoa_id: int) -> UltimaParte | None:
        """A parte mais recente da pessoa, em qualquer papel."""
        return self._ultima.get(pessoa_id)

    def pares(self) -> list[Par]:
        """Todos os pares que já aconteceram, nas duas fontes, em ordem."""
        return sorted(self._quando)

    def filas_dos_irmaos(self) -> list[FilaDeIrmaos]:
        """As filas dos irmãos, na ordem do cadastro de partes.

        Uma por fila do cadastro que tenha parte ativa aberta a irmãos. Cada
        uma tem só os irmãos **ativos que a fazem**: quem não faz a Leitura
        não tem lugar na fila dela, e a sugestão nunca o proporia ali.
        """
        tipos_da_fila: dict[int, list[int]] = {}
        for t in self._tipos.values():
            if t.ativo and t.para_irmaos:
                tipos_da_fila.setdefault(t.fila, []).append(t.id)
        filas = []
        for fila, ids in tipos_da_fila.items():
            membros = [
                p for p in self._irmaos if p.ativa and any(i in p.partes for i in ids)
            ]
            membros.sort(key=lambda p: self._chave_de_irmao(fila, p))
            filas.append(FilaDeIrmaos(fila, tuple(ids), tuple(membros)))
        return filas

    def ultima_na_fila(self, fila: int, pessoa_id: int) -> UltimaNaFila | None:
        return self._ultima_na_fila.get((fila, pessoa_id))

    def dias_no_mes(self, pessoa_id: int) -> tuple[datetime.date, ...]:
        """Os dias, em outras datas do mês da reunião, em que a pessoa tem parte."""
        return self._no_mes.get(pessoa_id, ())

    def no_mes(self) -> dict[int, tuple[datetime.date, ...]]:
        return dict(self._no_mes)

    def _chave_de_irmao(
        self, fila: int, pessoa: pessoas.Pessoa
    ) -> tuple[datetime.date, str, str, int]:
        ultima = self._ultima_na_fila.get((fila, pessoa.id))
        return (
            _NUNCA if ultima is None else ultima.data,
            _sem_acento(pessoa.nome),
            pessoa.nome,
            pessoa.id,
        )

    def ausente_ate(self, pessoa_id: int) -> datetime.date | None:
        """O último dia da ausência de quem está ausente na data, ou `None`."""
        return self._ausentes.get(pessoa_id)

    def conhece(self, pessoa_id: int) -> bool:
        """Se a pessoa está no cadastro, ativa ou não."""
        return pessoa_id in self._por_id

    def par_feito(self, principal_id: int, ajudante_id: int) -> bool:
        """Se o par já aconteceu **nesta direção**, em qualquer fonte."""
        return (principal_id, ajudante_id) in self._quando

    def _data_na_fila(self, pessoa: pessoas.Pessoa) -> datetime.date:
        ultima = self._ultima.get(pessoa.id)
        return _NUNCA if ultima is None else ultima.data

    def _chave_de_fila(
        self, pessoa: pessoas.Pessoa
    ) -> tuple[datetime.date, str, str, int]:
        # O nome sem acento vem antes do nome com acento para "Érica" ficar
        # entre "Elisa" e "Fabiana", e não depois de "Zilda". O id no fim
        # desempata duas irmãs de mesmo nome, que o cadastro permite.
        return (
            self._data_na_fila(pessoa),
            _sem_acento(pessoa.nome),
            pessoa.nome,
            pessoa.id,
        )

    # -----------------------------------------------------------------
    # A sugestão
    # -----------------------------------------------------------------

    def sugerir(
        self,
        tipo_de_parte_id: int,
        ocupadas: Iterable[int] = (),
        rascunho: Iterable[Par] = (),
        *,
        principal: int | None = None,
        ajudante: int | None = None,
        evitar: Iterable[Par] = (),
    ) -> Sugestao | None:
        """Uma dupla para uma parte, ou `None` se não houver dupla possível.

        `ocupadas` são as pessoas que já estão noutra parte da mesma
        reunião -- ninguém faz duas. `rascunho` são as outras duplas da
        semana em montagem: ainda não foram gravadas, mas contam como
        feitas para a regra 1.

        `principal` ou `ajudante`, quando vêm, são a escolha do dono, e a
        sugestão só completa o que falta. A escolha dele **não passa pelas
        regras duras**: se ele pôs como principal quem é só ajudante, é
        decisão dele, e o sistema não a desfaz. As regras duras valem para
        quem o sistema escolhe.

        `evitar` são duplas recusadas pelo dono nesta parte. Ao contrário
        do rascunho, que só pesa, elas ficam **de fora** -- inclusive no
        beco sem saída. Pedir outra sugestão e receber a mesma seria o
        sistema não ouvir.

        A parceira com quem a irmã já fez no sentido contrário só é escolhida
        quando não há outra para ela; aí a sugestão leva `dupla_invertida`.

        As regras duras nunca cedem: quem é só ajudante nunca é principal,
        e a principal precisa ter este tipo de parte no cadastro.

        `None` quando não sobra dupla: menos de duas pessoas livres,
        nenhuma que possa ser principal, ou todas recusadas. O sistema não
        inventa.
        """
        # As duas escolhidas: não há o que sugerir, e a dupla volta como
        # está, sem etiqueta -- quem escolheu foi o dono.
        if principal is not None and ajudante is not None:
            return Sugestao(principal, ajudante, ())

        fixas = {i for i in (principal, ajudante) if i is not None}
        # Quem está ausente fica de fora da escolha do sistema -- mas não da
        # do dono: se ele a fixou, a escolha dele vale, e a tela avisa.
        fora = (set(ocupadas) | self._ausentes.keys()) - fixas
        livres = [p for p in self._fila if p.id not in fora]
        # Quem o dono escolheu entra mesmo fora da fila -- desativada numa
        # semana antiga reaberta. Vai para o fim: a posição dela na fila
        # não decide nada, porque ela já está escolhida.
        na_fila = {p.id for p in livres}
        livres += [
            self._por_id[i] for i in sorted(fixas - na_fila) if i in self._por_id
        ]
        # Um conjunto, lido uma vez: `rascunho` pode ser um gerador, e um
        # gerador lido duas vezes chega vazio na segunda.
        do_rascunho = set(rascunho)
        recusados = set(evitar)
        feitos = self._quando.keys() | do_rascunho

        def pode(pessoa: pessoas.Pessoa, papel: Papel) -> bool:
            if papel == "principal":
                if principal is not None:
                    return pessoa.id == principal
                if pessoa.id == ajudante:
                    return False
                return not pessoa.so_ajudante and tipo_de_parte_id in pessoa.partes
            if ajudante is not None:
                return pessoa.id == ajudante
            return pessoa.id != principal

        # Primeiro, um par inédito. A do topo da fila tenta os dois papéis
        # -- o da alternância primeiro -- antes de a sugestão passar para a
        # seguinte. É o "tenta outra principal antes de desistir".
        #
        # **Duas passadas: a regra do mês cede antes do par repetido.** Na
        # primeira, quem já tem parte no mês do calendário fica de fora (a
        # escolha do dono não: ela vale). Se não sobra par, a segunda passada
        # aceita quem tem parte no mês, e a tela avisa -- é a regra que
        # "não trava". Só depois disso a sugestão repete um par, que o
        # CLAUDE.md põe como último recurso.
        #
        # **A dupla invertida cede primeiro, e sem pular a do topo.** Para
        # cada âncora, a sugestão procura antes uma parceira com quem ela
        # nunca fez em nenhum sentido, nos dois papéis; só depois aceita a
        # invertida. O laço fica dentro da âncora de propósito: fora dele, a
        # do topo seria pulada por não ter parceira nova, e a preferência
        # passaria na frente do rodízio. E dentro da passada do mês, para a
        # invertida ceder antes da regra do mês.
        for evitar_mes in (True, False):
            if not evitar_mes and not self._no_mes:
                break

            def no_mes(p: pessoas.Pessoa, evitar: bool = evitar_mes) -> bool:
                return evitar and p.id in self._no_mes and p.id not in fixas

            for ancora in livres:
                if no_mes(ancora):
                    continue
                for evitar_invertida in (True, False):
                    for papel in self._papeis_por_preferencia(ancora):
                        if not pode(ancora, papel):
                            continue
                        outro = _oposto(papel)
                        validas = [
                            p
                            for p in livres
                            if p.id != ancora.id
                            and not no_mes(p)
                            and pode(p, outro)
                            and _par(ancora, papel, p) not in feitos
                            and _par(ancora, papel, p) not in recusados
                            and not (
                                evitar_invertida
                                and _par(ancora, papel, p)[::-1] in feitos
                            )
                        ]
                        if validas:
                            parceira = self._pela_alternancia(validas, outro)
                            esta_principal, esta_ajudante = _papeis(
                                ancora, papel, parceira
                            )
                            return self._montar(
                                esta_principal,
                                esta_ajudante,
                                livres,
                                fixas,
                                repetido=False,
                                invertida=(esta_ajudante.id, esta_principal.id)
                                in feitos,
                            )

        # Beco sem saída: todo par possível já aconteceu. Repete o que
        # aconteceu há mais tempo, e a etiqueta avisa. O importado, sem
        # data, conta como o mais antigo; o do rascunho, como o mais novo.
        melhor: (
            tuple[tuple[datetime.date, int, int], pessoas.Pessoa, pessoas.Pessoa] | None
        )
        melhor = None
        for i, ancora in enumerate(livres):
            for papel in self._papeis_por_preferencia(ancora):
                if not pode(ancora, papel):
                    continue
                for j, parceira in enumerate(livres):
                    if parceira.id == ancora.id or not pode(parceira, _oposto(papel)):
                        continue
                    par = _par(ancora, papel, parceira)
                    if par in recusados:
                        continue
                    quando = _AGORA if par in do_rascunho else self._quando.get(par)
                    chave = (_NUNCA if quando is None else quando, i, j)
                    if melhor is None or chave < melhor[0]:
                        melhor = (chave, *_papeis(ancora, papel, parceira))

        if melhor is None:
            return None
        return self._montar(melhor[1], melhor[2], livres, fixas, repetido=True)

    def sugerir_irmao(
        self,
        tipo_de_parte_id: int,
        ocupadas: Iterable[int] = (),
        *,
        evitar: Iterable[int] = (),
    ) -> int | None:
        """O irmão para uma parte, ou `None` se não houver irmão possível.

        O primeiro da fila **daquela parte** entre quem pode agora: ativo,
        não ausente, sem outra parte nesta reunião, e que o dono não
        recusou. Quem já tem parte no mês fica para depois, e só é proposto
        se não sobra mais ninguém -- a regra do mês não trava. Entre os que
        já têm parte no mês, vale a ordem da fila: a sugestão não vai
        buscar "quem tem menos partes", que seria uma regra nova.
        """
        tipo = self._tipos.get(tipo_de_parte_id)
        if tipo is None:
            return None
        fila = next((f for f in self.filas_dos_irmaos() if f.fila == tipo.fila), None)
        if fila is None:
            return None
        fora = set(ocupadas) | set(evitar) | self._ausentes.keys()
        livres = [p.id for p in fila.pessoas if p.id not in fora]
        sem_mes = [i for i in livres if i not in self._no_mes]
        escolhidos = sem_mes or livres
        return escolhidos[0] if escolhidos else None

    def sugerir_semana(
        self, partes: Sequence[PedidoDeParte], ocupadas: Iterable[int] = ()
    ) -> list[Sugestao | None]:
        """Uma sugestão para cada parte, na ordem pedida.

        O que o dono escolheu à mão fica, e pesa antes de tudo: quem ele pôs
        em **qualquer** parte está ocupado para as outras -- uma parte vazia
        no topo não pode levar quem ele já pôs na Parte 3. Por isso a dupla
        que ele completou não precisa entrar no rascunho: com as duas
        ocupadas, ela não tem como ser sugerida de novo. Depois, cada
        sugestão ocupa as pessoas para as partes seguintes e, nas duplas,
        entra no rascunho, para a mesma dupla não sair duas vezes.

        A parte completa volta como está, sem etiqueta: não há o que
        sugerir nela.

        **O Discurso vem antes da Leitura.** As partes de irmão são
        resolvidas com as que não são a primeira da semana na frente,
        qualquer que seja a ordem dos cartões: quem está no topo das duas
        filas fica com o Discurso, e a Leitura recebe o seguinte. Vale
        dentro da semana sugerida; entre semanas, vale o que já está gravado.
        """
        fora = set(ocupadas)
        for parte in partes:
            fora.update(i for i in (parte.principal, parte.ajudante) if i is not None)
        rascunho: list[Par] = []

        sugestoes: list[Sugestao | None] = [None] * len(partes)
        ordem = sorted(
            range(len(partes)),
            key=lambda i: (
                partes[i].irmao and self._e_primeira(partes[i].tipo_de_parte_id),
                i,
            ),
        )
        for i in ordem:
            parte = partes[i]
            if parte.irmao:
                if parte.principal is not None:
                    sugestoes[i] = Sugestao(parte.principal, None, ())
                    continue
                irmao = self.sugerir_irmao(parte.tipo, fora, evitar=parte.evitar_irmaos)
                if irmao is not None:
                    sugestoes[i] = Sugestao(irmao, None, ())
                    fora.add(irmao)
                continue
            sugestao = self.sugerir(
                # A completa não precisa de tipo: `sugerir` a devolve como
                # está antes de olhá-lo.
                0 if parte.completa else parte.tipo,
                fora,
                rascunho,
                principal=parte.principal,
                ajudante=parte.ajudante,
                evitar=parte.evitar,
            )
            sugestoes[i] = sugestao
            # A parte completa também passa por aqui, e é inofensivo: as
            # duas já estavam ocupadas. Separá-la seria um guarda que
            # nenhum teste distingue do outro.
            if sugestao is not None and sugestao.ajudante_id is not None:
                fora.update((sugestao.principal_id, sugestao.ajudante_id))
                rascunho.append((sugestao.principal_id, sugestao.ajudante_id))
        return sugestoes

    def _e_primeira(self, tipo_de_parte_id: int | None) -> bool:
        tipo = self._tipos.get(tipo_de_parte_id) if tipo_de_parte_id else None
        return bool(tipo and tipo.primeira)

    def _papeis_por_preferencia(self, pessoa: pessoas.Pessoa) -> tuple[Papel, Papel]:
        ultima = self._ultima.get(pessoa.id)
        if ultima is not None and ultima.papel == "principal":
            return ("ajudante", "principal")
        return ("principal", "ajudante")

    def _pela_alternancia(
        self, validas: list[pessoas.Pessoa], papel: Papel
    ) -> pessoas.Pessoa:
        """A primeira da fila entre as válidas, com a alternância no empate.

        Só disputa quem está na mesma altura da fila que a primeira. Ir
        buscar lá atrás alguém que alterna seria passar a regra 3 na
        frente da 2.
        """
        altura = self._data_na_fila(validas[0])
        empatadas = [p for p in validas if self._data_na_fila(p) == altura]
        for pessoa in empatadas:
            ultima = self._ultima.get(pessoa.id)
            if ultima is None or ultima.papel != papel:
                return pessoa
        return validas[0]

    def _montar(
        self,
        principal: pessoas.Pessoa,
        ajudante: pessoas.Pessoa,
        livres: list[pessoas.Pessoa],
        fixas: set[int],
        repetido: bool,
        invertida: bool = False,
    ) -> Sugestao:
        """A dupla com as etiquetas do que foi afrouxado para chegar nela.

        As etiquetas falam só de quem **o sistema** escolheu. Se o dono
        fixou a principal, a posição dela na fila e o papel da última vez
        dela foram decisão dele, e acusá-los seria o sistema reclamar da
        escolha que ele mesmo declara ser direito do dono. O par repetido
        continua valendo: ele é dos dois juntos.
        """
        sugeridas = [p for p in (principal, ajudante) if p.id not in fixas]
        etiquetas: list[Etiqueta] = []
        if repetido:
            etiquetas.append("par_repetido")
        # Só fora do beco sem saída: lá o par repetido já é o aviso mais
        # forte, e dizer também que é invertido seria ruído.
        elif invertida:
            etiquetas.append("dupla_invertida")

        # Fora da ordem: alguém livre fez parte há MAIS tempo que uma das
        # sugeridas e ficou de fora. Estritamente mais tempo -- ficar de
        # fora de um empate não é furar a fila.
        altura = max(self._data_na_fila(p) for p in sugeridas)
        escolhidas = {principal.id, ajudante.id}
        # Quem tem parte no mês não conta como "livre": foi pulado pela regra
        # do mês, e nenhuma regra cedeu por isso -- senão toda sugestão que a
        # respeita ganharia uma etiqueta dizendo o contrário.
        if any(
            p.id not in escolhidas
            and p.id not in self._no_mes
            and self._data_na_fila(p) < altura
            for p in livres
        ):
            etiquetas.append("fora_da_ordem")

        ultima_principal = self._ultima.get(principal.id)
        if (
            principal.id not in fixas
            and ultima_principal is not None
            and ultima_principal.papel == "principal"
        ):
            etiquetas.append("repetiu_principal")

        # Quem é só ajudante repete o papel sempre, e não há o que avisar.
        ultima_ajudante = self._ultima.get(ajudante.id)
        if (
            ajudante.id not in fixas
            and ultima_ajudante is not None
            and ultima_ajudante.papel == "ajudante"
            and not ajudante.so_ajudante
        ):
            etiquetas.append("repetiu_ajudante")

        return Sugestao(principal.id, ajudante.id, tuple(etiquetas))


def carregar(
    sem: datetime.date | None = None,
    ausentes_em: datetime.date | None = None,
    mes_em: datetime.date | None = None,
) -> Rodizio:
    """O rodízio com o cadastro e o histórico do banco, nas duas fontes.

    O histórico inteiro vem para a memória. São algumas partes por semana
    -- poucas centenas de linhas por ano --, e ter tudo à mão deixa cada
    regra ser uma função simples, em vez de uma consulta por pergunta.

    `sem` deixa de fora as designações de uma data: a da semana que está
    sendo registrada. Salvar uma semana **substitui** o que havia naquela
    data, então o que está gravado nela não é "antes" -- é justamente o
    que vai ser trocado. Sem isso, reabrir uma semana para corrigir faria
    cada dupla dela aparecer como par repetido, e a fila contaria como
    feita a parte que está sendo refeita.

    Só aquela data sai, de propósito. As semanas **posteriores** a ela
    continuam contando: corrigir a semana de 23/09 não desfaz o que
    aconteceu em 30/09. E o histórico importado nunca sai, porque não tem
    data -- o filtro só alcança as designações.

    `ausentes_em` é a data em que se pergunta quem está ausente: a da
    reunião, para a sugestão; para a fila, a que a tela pedir. Sem ela,
    ninguém é tratado como ausente.

    `mes_em` é a data cujo **mês do calendário** se consulta: quem tem
    parte em outra data do mesmo mês e ano (a data em edição não conta).
    Conta a parte de quem só cobriu, porque ele de fato a fez. Sem ela, a
    regra do mês não age.
    """
    todas = pessoas.listar()
    # As irmãs formam a fila delas e as duplas; os irmãos têm as filas
    # deles, uma por fila do cadastro de partes. Misturar os dois poria
    # cada irmão na fila das irmãs como quem "nunca fez".
    cadastro = [p for p in todas if p.grupo == "irma"]
    irmaos = [p for p in todas if p.grupo == "irmao"]
    tipos = cadastro_de_partes.listar(incluir_desativados=True)
    with conexao() as conn, conn.cursor() as cursor:
        # O `id` desempata a mesma data, como em `designacoes.historico`:
        # a fila e a página da irmã não podem discordar sobre a última
        # parte se a premissa de um papel por reunião um dia falhar.
        cursor.execute(
            """
            SELECT data, tipo_de_parte_id, principal_id, ajudante_id,
                   principal_substituta, ajudante_substituta
              FROM designacao
             ORDER BY data, id
            """
        )
        feitas: list[Feita] = []
        dos_irmaos: list[FeitaDeIrmao] = []
        no_mes: dict[int, list[datetime.date]] = {}
        for d, tipo, p, a, ps, as_ in cursor.fetchall():
            if d == sem:
                continue
            # Sem ajudante é parte de irmão: não forma par.
            if a is None:
                dos_irmaos.append(FeitaDeIrmao(d, int(p), int(tipo), bool(ps)))
            else:
                feitas.append(Feita(d, int(p), int(a), bool(ps), bool(as_)))
            if mes_em is not None and (d.year, d.month) == (mes_em.year, mes_em.month):
                for pessoa in (p, a):
                    if pessoa is not None:
                        no_mes.setdefault(int(pessoa), []).append(d)
        cursor.execute("SELECT principal_id, ajudante_id FROM historico_importado_par")
        importados = [(int(p), int(a)) for p, a in cursor.fetchall()]
        ausentes = (
            ausencias.ausentes_em(cursor, ausentes_em)
            if ausentes_em is not None
            else {}
        )
    return Rodizio(
        cadastro,
        feitas,
        importados,
        ausentes,
        irmaos=irmaos,
        partes_dos_irmaos=dos_irmaos,
        tipos=tipos,
        no_mes={i: tuple(sorted(set(ds))) for i, ds in no_mes.items()},
    )


def _sem_acento(nome: str) -> str:
    decomposto = unicodedata.normalize("NFD", nome)
    return "".join(c for c in decomposto if not unicodedata.combining(c)).casefold()


def _oposto(papel: Papel) -> Papel:
    return "ajudante" if papel == "principal" else "principal"


def _papeis(
    ancora: pessoas.Pessoa, papel: Papel, parceira: pessoas.Pessoa
) -> tuple[pessoas.Pessoa, pessoas.Pessoa]:
    """(principal, ajudante), conforme o papel da âncora."""
    return (ancora, parceira) if papel == "principal" else (parceira, ancora)


def _par(ancora: pessoas.Pessoa, papel: Papel, parceira: pessoas.Pessoa) -> Par:
    principal, ajudante = _papeis(ancora, papel, parceira)
    return (principal.id, ajudante.id)
