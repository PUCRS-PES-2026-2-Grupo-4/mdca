#!/usr/bin/env sh
# Roda as fases em ordem; para na primeira que falhar.
set -e
cd "$(dirname "$0")"
for fase in p1-gestao p2-contas p3-lancamentos p4-filtros p5-pendencias p6-visoes p6b-detalhes p7-acoes p8-relatorios p9-extras; do
  echo "=== $fase"
  node "$fase.mjs"
done
