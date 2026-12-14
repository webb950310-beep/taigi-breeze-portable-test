---
license: apache-2.0
base_model:
- doggy8088/ggml-breeze-asr-26
library_name: whisper.cpp
language:
- zh
- nan
tags:
- whisper
- ggml
- quantized
- q4_k
- asr
- speech-recognition
- breeze-asr
pipeline_tag: automatic-speech-recognition
---

# ggml-breeze-asr-26-q4_k

This repository provides a **Q4_K quantized version** of Breeze-ASR-26 for efficient local inference using `whisper.cpp`.

## Overview

- Model: Breeze-ASR-26 (Whisper-based ASR)  
- Format: ggml (whisper.cpp compatible)  
- Quantization: Q4_K  
- Target: reduced memory usage and faster local inference  

## Model Lineage

1. https://huggingface.co/openai/whisper-large-v2  
2. https://huggingface.co/MediaTek-Research/Breeze-ASR-26  
3. https://huggingface.co/doggy8088/ggml-breeze-asr-26  
4. This repository (Q4_K quantized derivative)

## Changes Made

- Quantized from the original FP16 ggml model to Q4_K  
- Tool: whisper.cpp (`whisper-quantize`)  
- No additional training or fine-tuning  
- The model architecture and weights were not altered beyond quantization  

## Files

- `ggml-breeze-asr-26-q4_k.bin` (888.9 MB)

## Notes

Quantization may introduce differences in output compared to the original model, including reduced accuracy in certain scenarios.

## Attribution

- This is an unofficial quantized derivative and is not an official release from MediaTek Research.  
- This repository is distributed under the Apache License 2.0, consistent with the upstream models.  
- No NOTICE file was provided in the upstream repositories at the time of publishing.  

## Disclaimer

This repository redistributes a quantized derivative of upstream models.  

The original model, including its training data, licensing, and intended use, is provided by the original authors. This repository does not modify or make claims about those aspects beyond quantization.  

Users are responsible for reviewing the upstream repositories and ensuring compliance with applicable licenses and use cases.