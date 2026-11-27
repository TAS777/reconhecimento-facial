# Relatório de Impacto à Proteção de Dados Pessoais (RIPD): modelo

> **Modelo de apoio para o controlador** (escola ou Secretaria Municipal de Educação), a ser completado e revisado pelo(a) encarregado(a) de dados e pela assessoria jurídica. Atende ao art. 38 da LGPD e às cautelas do art. 7º do PL nº 0069/2026 de São Luís (estudos técnicos, avaliação de impacto, consulta à comunidade e projeto-piloto). As partes técnicas, sobre como o sistema funciona, já vêm preenchidas pelo fornecedor. **As decisões sobre necessidade, base legal e prazos são do controlador.**

## 1. Identificação

| Item | Preenchimento |
|---|---|
| Controlador | [Escola / Secretaria Municipal de Educação de São Luís] |
| Encarregado(a) (DPO) | [Nome, contato] |
| Operador / fornecedor | [Razão social, CNPJ, contato] |
| Sistema | Controle de Acesso (aplicativo Android, versão [x.y]) |
| Unidades do piloto | [Escolas, número de estudantes e servidores] |
| Data e versão do RIPD | [dd/mm/aaaa · v1] |

## 2. Finalidade e necessidade

- **Finalidade única:** registrar a entrada e a saída de estudantes, servidores e visitantes, para a segurança da comunidade escolar.
- **Fora da finalidade:** frequência escolar oficial, concessão ou corte de benefícios, vigilância de comportamento, avaliação disciplinar e qualquer uso comercial.
- **Problema concreto que justifica a medida:** [descrever o risco real observado nas unidades: acesso de pessoas não autorizadas, saída de estudantes sem registro etc., com dados se houver].
- **Por que meios menos invasivos não bastam:** [justificar; por exemplo, o código ou crachá sozinho permite empréstimo entre estudantes]. A biometria é **opcional**, e o código de acesso e o registro manual continuam disponíveis para todos.

## 3. Dados tratados

| Dado | Titulares | Obrigatório? | Observação |
|---|---|---|---|
| Nome, categoria, código de acesso | Todos | Sim | Sem biometria |
| Responsável legal e vínculo | Menores | Sim, para menores | |
| Representação numérica do rosto (128 valores) | Quem tem base legal registrada | **Não** | Dado pessoal sensível (LGPD, art. 5º, II). Nenhuma foto é guardada |
| Data, hora, tipo (entrada/saída) e método do registro | Todos | Sim | |
| Nome, documento e motivo | Visitantes | Sim | Sem biometria |
| Registro de atividades administrativas | Administradores | Sim | Prestação de contas |

**Não tratados:** imagens, vídeos, idade, gênero, cor da pele, expressões e localização.

## 4. Base legal

- **Biometria:** [escolher e fundamentar] consentimento específico e destacado do responsável (art. 11, I, e art. 14, §1º) **ou** execução de política pública prevista em lei ou regulamento (art. 11, II, b). O parecer nº 076/2026 da Procuradoria-Geral da Câmara recomenda não presumir que o consentimento seja a única base possível.
- **Demais dados:** [art. 7º, III: execução de políticas públicas / outra].
- **Melhor interesse da criança e do adolescente (art. 14):** [justificar].
- O sistema registra, para cada pessoa, a base legal e a data em que o titular ou responsável foi informado.

## 5. Ciclo de vida dos dados

1. **Coleta:** cadastro feito por administrador autenticado. A biometria só pode ser capturada se houver base legal registrada.
2. **Armazenamento:** criptografado (AES-256-GCM) no próprio aparelho, com chave protegida pelo Android Keystore. O backup automático do Android para a nuvem está desativado.
3. **Uso:** comparação local do rosto com os cadastros, com prova de vida (movimentos aleatórios da cabeça e da boca) contra fraude por foto.
4. **Compartilhamento:** nenhum. Exportações (planilha e backup criptografado com senha) só por administrador, e cada uma fica registrada.
5. **Eliminação:** a biometria é apagada na revogação ou no desligamento da pessoa. Os registros de acesso e de atividades são apagados automaticamente após o prazo de guarda de [prazo].

## 6. Riscos e medidas

| Risco | Prob. | Impacto | Medidas existentes | Medidas adicionais do controlador |
|---|---|---|---|---|
| Identificação errada (falso positivo) | [ ] | [ ] | Limiar de semelhança; prova de vida com confirmação de identidade; anulação de registro com motivo; indicador de registros anulados | [Revisão periódica dos indicadores] |
| Não reconhecer a pessoa (falso negativo) | [ ] | [ ] | Código de acesso e registro manual sempre disponíveis; indicador de uso alternativo por quem tem biometria | |
| **Viés algorítmico** (desempenho desigual entre grupos) | [ ] | **Alto** | Indicadores de qualidade por período; nenhuma decisão automática sobre a pessoa | **Teste de desempenho no piloto, separado por grupos (cor da pele, faixa etária, uso de óculos etc.), antes de ampliar** |
| Fraude com foto ou vídeo | [ ] | [ ] | Prova de vida com desafios sorteados | [Supervisão presencial no ponto de acesso] |
| Vazamento por perda ou roubo do aparelho | [ ] | [ ] | Criptografia; senha de administrador com bloqueio progressivo; modo totem | [Bloqueio de tela do aparelho; inventário] |
| Uso para outra finalidade (frequência, benefícios) | [ ] | Alto | Aviso no app, nas planilhas e no termo; sem integração automática | [Norma interna proibindo] |
| Constrangimento ou discriminação de quem não autoriza | [ ] | [ ] | Alternativa sem prejuízo; cadastro sem biometria | [Orientação às equipes] |
| Acesso indevido por funcionário | [ ] | [ ] | Senha de administrador; registro de atividades | [Perfis por função, prevista em versão futura] |

## 7. Consulta à comunidade escolar

[Descrever reuniões com pais, conselho escolar e servidores: datas, participantes, dúvidas levantadas e respostas.]

## 8. Plano do projeto-piloto

- Unidades, duração ([ex.: 60 dias]) e público;
- **Indicadores a medir:** taxa de registros anulados, uso de código ou registro manual por quem tem biometria, falhas de prova de vida, tempo médio de registro e satisfação;
- **Critério para continuar:** [ex.: anulações abaixo de X% e sem diferença significativa entre grupos];
- **Critério para suspender:** [ex.: qualquer evidência de viés ou incidente de segurança].

## 9. Conclusão do controlador

[Parecer do encarregado sobre a necessidade, a proporcionalidade e os riscos residuais aceitos, com data e assinatura.]
