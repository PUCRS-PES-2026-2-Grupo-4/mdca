#!/bin/sh
# Derruba o stack ativo (sem apagar volumes), sobe o da worktree com banco novo, cadastra p1–p3 e roda a verificação.
# Uso: verificar-worktree.sh <checkout do repo> <projecao|relatorio|metricas|pequenos>
set -e
DIR=$(cd "$(dirname "$0")" && pwd)
LOGS=${SAIDA:-$DIR/saida}
mkdir -p "$LOGS"
ATIVO=$(docker ps --filter name=financial_service --format '{{.Label "com.docker.compose.project.working_dir"}}|{{.Label "com.docker.compose.project"}}')
if [ -n "$ATIVO" ]; then (cd "${ATIVO%%|*}" && COMPOSE_PROJECT_NAME="${ATIVO##*|}" docker compose down >/dev/null 2>&1); fi
PROJETO="verif-$(basename "$1" | tr -cd 'a-z0-9-' | tail -c 20)-$(date +%H%M%S)"
(cd "$1" && COMPOSE_PROJECT_NAME="$PROJETO" make up > "$LOGS/up-$PROJETO.log" 2>&1)
until curl -sf localhost:8080/health >/dev/null && curl -sf localhost:8081/health >/dev/null && curl -sf localhost:3000 >/dev/null; do sleep 3; done
echo "stack $PROJETO no ar"
cd "$DIR"
node p1-gestao.mjs >/dev/null && node p2-contas.mjs >/dev/null && node p3-lancamentos.mjs | grep -c '^ok' | sed 's/^/lançamentos criados: /'
node verifica.mjs "$2" | grep -E "^(PASSOU|FALHOU|        )|FALHA|TODOS"
