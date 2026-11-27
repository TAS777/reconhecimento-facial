# Modelos de IA e bibliotecas: origem e licenças

Registro de procedência dos componentes de reconhecimento facial usados no aplicativo. Os arquivos foram baixados das fontes oficiais em 21/10/2026, **sem modificação**. O hash SHA-256 permite conferir que o arquivo distribuído é o original.

| Componente | Função | Versão | Licença | Fonte oficial |
|---|---|---|---|---|
| face-api.js | Detecção, pontos do rosto e reconhecimento (modelo atual) | Não indicada no arquivo (a última publicada é a 0.22.2, de 2020) | MIT | github.com/justadudewhohacks/face-api.js |
| MediaPipe Tasks Vision | Detecção e 478 pontos do rosto (modelo novo) | 1.1.0 (npm `@mediapipe/tasks-vision`) | Apache 2.0 | github.com/google-ai-edge/mediapipe |
| Face Landmarker (`face_landmarker.task`) | Modelo de detecção e pontos do rosto | float16 v1 | Apache 2.0 | storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task |
| SFace (`face_recognition_sface_2021dec.onnx`) | Assinatura do rosto para reconhecimento (modelo novo) | 2021dec (fp32) | Apache 2.0 | github.com/opencv/opencv_zoo (models/face_recognition_sface) e huggingface.co/opencv/face_recognition_sface |
| ONNX Runtime Web | Executa o modelo SFace no aparelho | 1.30.0 (npm `onnxruntime-web`) | MIT | github.com/microsoft/onnxruntime |

As licenças completas estão junto dos arquivos, em `assets/lib/mediapipe/LICENSE`, `assets/lib/sface/LICENSE` e `assets/lib/ort/LICENSE`.

## Hashes SHA-256

```
0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79  assets/lib/sface/face_recognition_sface_2021dec.onnx
64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff  assets/lib/mediapipe/face_landmarker.task
9d5fc9ef74b22329cf9aa88dc543956d192b8c254210b187271614713eb5b10c  assets/lib/mediapipe/vision_bundle.mjs
7c652617b5bef832f42878ce8c5f752b0724bca6054e4bc1013a37d4b1949723  assets/lib/mediapipe/wasm/vision_wasm_internal.js
782eda3ec1f414fdb4f1d66a8b59093eb4d5ab437e06117796abf05962d68eef  assets/lib/mediapipe/wasm/vision_wasm_internal.wasm
219e6a1fc8a9938268d18efca3c91d310bd2f4a59bbd13744df5b2b7fc6cee3b  assets/lib/ort/ort.wasm.min.mjs
e13f7f94fc51b4ca72b12faeb1ee95f4ace6dfbc8939bc718aabdc0a27c4299b  assets/lib/ort/ort-wasm-simd-threaded.mjs
3398c10d07d229bd91b364548e130e0e51a8e5704b88c7c083ebbeb78842dee2  assets/lib/ort/ort-wasm-simd-threaded.wasm
```

## Modelos avaliados e descartados

- **InsightFace (ArcFace, buffalo_l):** o código é MIT, mas os modelos treinados são licenciados **apenas para pesquisa não comercial**. O uso comercial exige licença paga da InsightFace.
- **SFace int8 (quantizado):** é menor, mas foi cerca de 3 vezes mais lento no ONNX Runtime Web (464 ms contra 149 ms por rosto, medido no PC).
- **@vladmandic/face-api:** repositório arquivado pelo autor em fevereiro de 2025.

## Pré-processamento do SFace

Reproduz o `FaceRecognizerSF` do OpenCV (`modules/objdetect/src/face_recognize.cpp`):
- 5 pontos (centros das íris, ponta do nariz e cantos da boca, da malha do MediaPipe) alinhados por transformação de semelhança aos pontos de referência de um recorte de 112×112;
- entrada em RGB, valores de 0 a 255, formato NCHW;
- saída de 128 valores, normalizada, comparada por similaridade de cosseno com o limiar de 0,363 recomendado pela OpenCV.

**Validação feita:** em 5 fotos reais da mesma pessoa, as semelhanças ficaram entre 0,52 e 0,76, todas acima do limiar. A taxa de confusão entre pessoas diferentes e a diferença de desempenho entre grupos são medidas pelo **Teste de precisão** do aplicativo, com voluntários.
