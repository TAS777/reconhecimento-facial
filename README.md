# Controle de Acesso com Reconhecimento Facial

Aplicativo **web e Android** para registrar a entrada e a saída de pessoas em escolas usando **reconhecimento facial com prova de vida**. Tudo roda **no próprio aparelho**: não há servidor, nenhuma imagem é guardada e os dados biométricos ficam criptografados.

O projeto foi pensado para um cenário real e sensível (dados de crianças e adolescentes), por isso a **privacidade e a conformidade com a LGPD** fazem parte da arquitetura desde o início.

![JavaScript](https://img.shields.io/badge/JavaScript-ES_Modules-F7DF1E?logo=javascript&logoColor=black)
![Android](https://img.shields.io/badge/Android-Capacitor_8-3DDC84?logo=android&logoColor=white)
![face-api.js](https://img.shields.io/badge/IA-face--api.js-blue)
![ONNX](https://img.shields.io/badge/IA-ONNX_Runtime_Web-005CED?logo=onnx&logoColor=white)
![LGPD](https://img.shields.io/badge/LGPD-privacy_by_design-6f42c1)

---

## Destaques

- **Reconhecimento facial em tempo real** pela câmera, 100% local (sem envio de imagens para a nuvem).
- **Prova de vida (anti-fraude):** o app pede movimentos aleatórios (virar o rosto, abrir a boca) que uma foto ou tela não consegue reproduzir.
- **Criptografia de ponta a ponta no aparelho:** AES-256-GCM, com a chave protegida pelo **Android Keystore** (plugin nativo em Java).
- **Biometria opcional:** código de acesso de 6 dígitos e registro manual continuam disponíveis para quem não quer ou não pode usar o rosto.
- **Modo totem (kiosk):** tela sempre ligada, barras do sistema ocultas e app fixado, para tablets dedicados à portaria.
- **Painel administrativo protegido por senha**, com bloqueio progressivo contra tentativas erradas e código de recuperação.
- **Registro de atividades (auditoria)** de tudo o que o administrador faz.
- **Backup criptografado com senha** (PBKDF2 + AES-GCM) e exportação de relatórios em planilha (CSV).
- **Teste de precisão com voluntários:** compara modelos de IA e mede erros **por grupo de pessoas** (idade, cor/raça, uso de óculos) para avaliar vieses.
- **Funciona offline** como PWA (service worker) e como APK Android.

---

## Como funciona

```
 Câmera ──► Detecção do rosto ──► Assinatura numérica (128 valores) ──► Comparação com cadastros
                                                                               │
                                          Pessoa reconhecida em 3 quadros seguidos
                                                                               │
                                       Prova de vida (desafios aleatórios) ──► Registro de entrada/saída
```

1. **Cadastro:** um administrador cadastra a pessoa (nome, categoria, responsável legal e base legal da LGPD). Se houver autorização, o app captura 5 amostras do rosto e guarda **apenas a representação numérica**, nunca a foto.
2. **Reconhecimento:** o totem compara o rosto da câmera com os cadastros. Para evitar falsos positivos, a mesma pessoa precisa ser reconhecida em quadros consecutivos.
3. **Prova de vida:** usando só a geometria dos 68 pontos do rosto, o app verifica giros de cabeça e abertura da boca em ordem aleatória, com tempo limite.
4. **Registro:** entrada ou saída é gravada com data, hora, método (facial, código ou manual) e se passou na prova de vida. Regras de repetição evitam registros duplicados.
5. **Retenção:** registros antigos são apagados automaticamente após o prazo de guarda configurado.

---

## Segurança e privacidade (LGPD)

| Medida | Implementação |
|---|---|
| Minimização de dados | Só os modelos de IA necessários são carregados. Idade, gênero e expressões **não** são analisados, e esses modelos são excluídos do APK no build. |
| Nenhuma imagem armazenada | Apenas vetores numéricos do rosto ficam salvos. |
| Criptografia em repouso | IndexedDB criptografado com AES-256-GCM. No APK, a chave mestra fica no Android Keystore (`SecureKeyPlugin.java`). |
| Sem backup na nuvem | `android:allowBackup="false"` no manifesto Android. |
| Senhas | Derivadas com PBKDF2-SHA256 (150 mil iterações), via Web Crypto API, sem bibliotecas externas. |
| Base legal por pessoa | Cada cadastro registra a base legal (LGPD, art. 11) e a data em que o titular/responsável foi informado. |
| Direitos do titular | Revogação da autorização apaga a biometria. Desligamento e exclusão de cadastro disponíveis. |
| Prestação de contas | Registro de atividades exportável (LGPD, art. 37). |
| Avaliação de vieses | Módulo de teste de precisão por grupo demográfico. |

A pasta [`docs/`](docs/) traz a documentação de apoio:
- [Modelo de RIPD](docs/ripd-modelo.md) (Relatório de Impacto à Proteção de Dados);
- [Termo para responsáveis](docs/termo-responsaveis.md);
- [Origem e licenças dos modelos de IA](docs/modelos-e-licencas.md), com hashes SHA-256 para conferência.

---

## Inteligência artificial

**Modelo em produção:** [face-api.js](https://github.com/justadudewhohacks/face-api.js) (TinyFaceDetector + 68 pontos do rosto + rede de reconhecimento), com distância euclidiana e limiar de 0,55.

**Modelo em avaliação:** MediaPipe Face Landmarker (478 pontos) + **SFace** (OpenCV Zoo) rodando com **ONNX Runtime Web**. Para isso, reimplementei em JavaScript o pré-processamento do `FaceRecognizerSF` do OpenCV:
- alinhamento do rosto por **transformação de semelhança por mínimos quadrados** (5 pontos levados a um recorte de 112×112), em [`align.js`](assets/js/align.js);
- entrada RGB em formato NCHW e comparação por **similaridade de cosseno** (limiar 0,363), em [`sface.js`](assets/js/sface.js).

Os dois modelos são comparados lado a lado pelo módulo de **Teste de precisão** do app. Modelos com licença restrita a pesquisa (como os do InsightFace) foram avaliados e descartados para permitir uso comercial.

---

## Tecnologias

- **Front-end:** HTML, CSS e JavaScript puro (ES Modules), sem framework
- **IA no navegador:** face-api.js, MediaPipe Tasks Vision, ONNX Runtime Web (WebAssembly)
- **Mobile:** Capacitor 8 (Android), plugins nativos em Java (`KioskPlugin`, `SecureKeyPlugin`)
- **Segurança:** Web Crypto API (AES-GCM, PBKDF2), Android Keystore
- **Armazenamento:** IndexedDB (criptografado) e localStorage (preferências)
- **PWA:** manifest e service worker para uso offline

---

## Estrutura do projeto

```
├── index.html                 # Interface do app (telas e diálogos)
├── sw.js                      # Service worker (uso offline)
├── manifest.webmanifest       # Configuração PWA
├── assets/
│   ├── css/index.css
│   ├── js/
│   │   ├── index.js           # Fluxo principal: câmera, reconhecimento e registros
│   │   ├── liveness.js        # Prova de vida
│   │   ├── people.js          # Cadastros e comparação de rostos
│   │   ├── attendance.js      # Registros de entrada/saída e exportação CSV
│   │   ├── secure-store.js    # Armazenamento criptografado (IndexedDB + AES-GCM)
│   │   ├── crypto.js          # PBKDF2, AES-GCM, códigos de recuperação
│   │   ├── admin.js           # Senha do administrador e bloqueio por tentativas
│   │   ├── audit.js           # Registro de atividades
│   │   ├── backup.js          # Backup criptografado com senha
│   │   ├── benchmark.js       # Teste de precisão e análise por grupo
│   │   ├── sface.js / align.js# MediaPipe + SFace (modelo em avaliação)
│   │   └── native.js          # Ponte com os plugins Android
│   └── lib/                   # Bibliotecas e modelos de IA (com licenças)
├── android/                   # Projeto Android (Capacitor)
│   └── app/src/main/java/com/reconhecimentofacial/app/
│       ├── KioskPlugin.java   # Modo totem
│       └── SecureKeyPlugin.java # Chave de criptografia no Android Keystore
├── scripts/build-web.js       # Copia o site para www/ removendo modelos não usados
└── docs/                      # RIPD, termo para responsáveis e licenças
```

---

## Como executar

### No navegador

A câmera só funciona em `localhost` ou HTTPS. Sirva a pasta do projeto com qualquer servidor estático, por exemplo:

```bash
npx serve .
```

Depois acesse `http://localhost:3000` e permita o uso da câmera. (Também funciona dentro do `htdocs` do XAMPP.)

### Gerar o APK Android

Pré-requisitos: Node.js, Android Studio e JDK 21.

```bash
npm install
npm run apk        # gera www/, sincroniza com o Capacitor e compila o APK de debug
```

O APK é gerado em `android/app/build/outputs/apk/debug/app-debug.apk`. Para abrir o projeto no Android Studio, use `npm run open`.

---

## Créditos e licenças

Os modelos e bibliotecas de terceiros mantêm suas licenças originais (MIT e Apache 2.0). Detalhes, versões e hashes em [docs/modelos-e-licencas.md](docs/modelos-e-licencas.md).

---

## Autor

**Thiago Santos**: [github.com/TAS777](https://github.com/TAS777)
