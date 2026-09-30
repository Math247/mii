# ADR 0007 — Hospedagem no Render, banco no Neon

**Estado:** **substituída** pelo [ADR 0009](0009-hospedagem-no-notebook-com-cloudflare-tunnel.md) em 30/09/2026, sem ter sido implementada · **Data:** 26/09/2026

## Contexto

A Fase 4 do roteiro põe o sistema no ar. Três restrições já existiam antes
desta decisão:

**Só ferramenta gratuita**, conforme o `CLAUDE.md`. Não é preferência: o
dono declarou não ter condições de arcar com custo nenhum.

**Origem única**, conforme o [ADR 0002](0002-front-react-mesma-origem.md).
Em produção, o build estático do front e a API precisam responder no mesmo
domínio, com `/api` roteado para o backend. É o que permite a sessão viver
em cookie `httpOnly` com `SameSite=Strict`.

**Processo persistente**, ainda que isso não estivesse escrito em lugar
nenhum. Duas defesas construídas na Fase 3 dependem disso: o pool de
conexões, que impede uma rajada de logins de esgotar o limite do
PostgreSQL, e o semáforo que limita verificações simultâneas do Argon2 a
seis, porque cada uma aloca 19 MiB.

O uso previsto é de **uma pessoa, cerca de uma vez por semana**, do
computador para montar a escala e do celular para enviar as mensagens.

## Decisão

**Aplicação no Render** (serviço web com Docker), **banco no Neon**.

Nenhum dos dois exige cartão de crédito, e nenhum é período de teste: o
Render dá 750 horas de instância por mês de forma permanente, e o plano
gratuito do Neon não tem prazo.

O Render serve um container só, que responde `/api` e entrega os arquivos
estáticos do front — o que satisfaz a origem única sem proxy externo.

> **A implementação está adiada.** A decisão foi tomada e registrada; o
> deploy acontece quando o dono retomar a Fase 4. O motivo do adiamento é
> priorizar a Fase 5, que é onde o sistema passa a resolver o problema
> para o qual foi feito.

## Consequências

**Aceitas:**

- **Cold start.** O serviço dorme após 15 minutos sem tráfego, e a
  primeira requisição seguinte leva cerca de um minuto. Com uso semanal,
  isso acontece umas quatro vezes por mês — e de novo sempre que houver
  uma pausa de quinze minutos no meio do trabalho.
- **O FastAPI passa a servir arquivos estáticos**, papel que hoje é do
  Vite e que ele não desempenha em produção.
- **Margem estreita, se um dia o serviço precisar ficar acordado.** Um
  serviço no ar 24 horas por dia consome 744 das 750 horas mensais. Cabe,
  mas só enquanto for o único serviço do workspace.

**Obtidas:**

- Custo zero, sem cartão e sem prazo.
- Nenhuma decisão da Fase 3 precisa ser revista.
- Domínio e certificado TLS inclusos, e domínio próprio aceito no plano
  gratuito quando houver um.

## Alternativas descartadas

### Vercel

Seria o mais confortável de operar: origem única nativa (`/api/*` para
funções Python, o resto estático), deploy por push, *preview* por pull
request e sem cold start perceptível.

Descartado porque **não há processo persistente**. O pool de conexões não
sobrevive entre invocações — contornável com o *pooler* do Neon, que é
uma boa troca — mas o semáforo do Argon2 simplesmente deixa de limitar
qualquer coisa, já que cada requisição roda no próprio processo. A
proteção contra esgotamento de memória sairia das nossas mãos e passaria
a depender de como a plataforma limita concorrência, o que não
controlamos nem medimos.

Trocar uma defesa auditada por conveniência operacional não pareceu
justo. **Se um dia o Vercel for escolhido, esta troca precisa de um ADR
próprio** que a registre — não pode acontecer de lado.

### Google Cloud Run

Mantém o processo persistente e acorda em segundos em vez de um minuto —
tecnicamente superior ao Render para este caso. São 2 milhões de
requisições mensais permanentes.

Descartado por exigir **cartão de crédito vinculado**, mesmo sem cobrança
dentro do limite, e o dono declarou não querer. A configuração também é
bem maior — `gcloud`, Artifact Registry, IAM, contas de serviço —, o que
é conteúdo de DevOps valioso, mas não muda o critério.

### GitHub Pages

Serve **apenas arquivos estáticos**. Não roda processo nenhum, então o
backend teria de morar em outro lugar — quebrando a origem única e, com
ela, a arquitetura de sessão inteira.

### PostgreSQL do próprio Render

Seria conveniente ter tudo num provedor só. Descartado por uma armadilha
que só aparece lendo a documentação: **o banco gratuito expira em 30 dias
e é apagado no dia 44**, depois de 14 dias de carência. Sem backup e sem
pool de conexões gerenciado no plano gratuito.

Para um sistema usado semanalmente, isso significaria montar a escala de
um mês e encontrar o banco inexistente no seguinte.

### Supabase

Free tier permanente e com mais coisas inclusas (autenticação,
armazenamento). Descartado por um detalhe que colide frontalmente com o
padrão de uso: **projetos pausam após 7 dias de inatividade**. O Mii é
usado cerca de uma vez por semana — todo acesso encontraria o projeto no
limite ou pausado.

O Neon também escala a zero, mas **retoma instantaneamente**, que é uma
diferença de natureza e não de grau.

### Fly.io e Koyeb

Eram opções óbvias até pouco tempo atrás. O Fly.io **encerrou o plano
gratuito**; o Koyeb **fechou o dele para novos usuários** em fevereiro de
2026, após a aquisição pela Mistral AI.

Ficam registrados porque são o que a maioria dos tutoriais ainda
recomenda — e porque mostram com que velocidade este tipo de decisão
envelhece.

### AWS com EKS, ECR, CodePipeline e rede própria

Avaliada a pedido do dono, com o objetivo declarado de aprender
infraestrutura. Estimativa levantada em 26/09/2026:

| Item | US$/mês |
| --- | ---: |
| EKS — control plane | 73,00 |
| 2 nós EC2 `t3.small` | 30,00 |
| NAT Gateway | 33,00 |
| Application Load Balancer | 19,00 |
| RDS `db.t4g.micro` + 20 GB | 14,00 |
| CodePipeline, CodeBuild, Secrets Manager, Route 53, ECR, CloudWatch | 7,30 |
| **Total** | **≈ 175** |

Cerca de novecentos reais por mês para um sistema de um usuário. Dois
pontos que valem mais que o total:

- **O control plane do EKS custa US$ 73 e não tem plano gratuito** — ele
  cobra por existir, sem nenhum pod rodando.
- **O NAT Gateway custa US$ 33** só para que os pods alcancem a internet.
  É o item que mais surpreende, porque não aparece em tutorial: o
  tutorial mostra o `kubectl apply` funcionando, não a fatura.

E o plano gratuito da AWS mudou: contas criadas depois de julho de 2025
não têm mais 12 meses de EC2 e RDS. O modelo é US$ 200 em créditos, que
expiram no menor prazo entre seis meses e o fim do saldo — com EKS, menos
de três meses só de control plane.

**Descartada pelo custo**, e com uma observação que vale para o
aprendizado: Deployment, Service, Ingress, ConfigMap, Secret, probes e
rolling update — o que uma entrevista pergunta sobre Kubernetes — se
aprende com **k3s ou kind local**, de graça, com o mesmo `kubectl`. O que
o EKS acrescenta é IAM, VPC e integração com balanceador, que é conteúdo
real e pode esperar.

Se um dia a AWS fizer sentido, a migração é relativamente barata porque
tudo já roda em container descrito em arquivo versionado — é o
[ADR 0001](0001-tudo-em-container.md) se pagando.

## Revisão

Esta decisão depende de planos gratuitos, que **mudam**. O Fly.io e o
Koyeb acabaram com os seus, e o Render encurtou o prazo do Postgres de 90
para 30 dias. Reavalie antes de implementar, e se o Render mudar as regras
depois disso.

Os números acima foram levantados em **26/09/2026** e devem ser
reconferidos, não copiados.
