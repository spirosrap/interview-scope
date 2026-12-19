#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p .local
cd .local
file=ggml-large-v3-turbo-q5_0.bin
if ! test -f "$file"; then
  curl --fail --retry 3 -LsS "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/$file" -o "$file.part"
  echo "394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2  $file.part" | shasum -a 256 -c -
  mv "$file.part" "$file"
fi
echo "394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2  $file" | shasum -a 256 -c -
if ! test -d whisper.cpp; then
  git clone --depth 1 --branch v1.9.6 https://github.com/ggml-org/whisper.cpp.git whisper.cpp
fi
test "$(git -C whisper.cpp rev-parse HEAD)" = "96ec4d9823e9d0211944172da35f9f29134af990"
cmake -S whisper.cpp -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DGGML_METAL_EMBED_LIBRARY=ON -DWHISPER_BUILD_TESTS=OFF
cmake --build build -j 5 --target whisper-cli
