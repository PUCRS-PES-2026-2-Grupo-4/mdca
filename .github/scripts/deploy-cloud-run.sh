#!/usr/bin/env bash
# Deploy de um serviço no Cloud Run: build + push no Artifact Registry, migração e
# `gcloud run deploy`, só quando a versão do manifest muda.
# Uso: deploy-cloud-run.sh <auth-service|management-service|financial-service>
# Env comum: GCP_PROJECT_ID, GCP_REGION, FORCE (true|false), GITHUB_OUTPUT.
# Env por serviço: ver configure(). Grava `url=<URL do serviço>` em GITHUB_OUTPUT.
set -euo pipefail

SERVICE="${1:?uso: deploy-cloud-run.sh <serviço>}"
MANIFEST=.release-please-manifest.json
ARTIFACT_REPO=mdca
TMP_DIR=$(mktemp -d)
trap 'rm -rf "$TMP_DIR"' EXIT

# Porta, variáveis obrigatórias, comando de migração e filtro jq das variáveis de runtime.
configure() {
  case "$SERVICE" in
    auth-service)
      PORT=8082
      # ADMIN_* têm defaults inseguros no config.Load (senha "change-me-admin"): exigidos aqui.
      REQUIRED=(DATABASE_URL JWT_SECRET ADMIN_USERNAME ADMIN_EMAIL ADMIN_PASSWORD)
      MIGRATE_ENV=(DATABASE_URL JWT_SECRET ADMIN_USERNAME ADMIN_EMAIL ADMIN_PASSWORD)
      MIGRATE_ENTRYPOINT=/app/auth-migrate
      MIGRATE_ARGS=(up)
      RUNTIME_ENV='{DATABASE_URL: env.DATABASE_URL, JWT_SECRET: env.JWT_SECRET, GIN_MODE: "release"}'
      ;;
    management-service)
      PORT=8081
      REQUIRED=(DATABASE_URL AUTH_URL)
      MIGRATE_ENV=(DATABASE_URL)
      MIGRATE_ENTRYPOINT=python
      MIGRATE_ARGS=(-m management_service.db.migrate up)
      # AUTH_SERV_URL: remover após o merge do #302.
      RUNTIME_ENV='{DATABASE_URL: env.DATABASE_URL, AUTH_API_URL: env.AUTH_URL,
        AUTH_SERV_URL: (env.AUTH_URL + "/api/v1"), APP_ENV: "production"}'
      ;;
    financial-service)
      PORT=8080
      REQUIRED=(DATABASE_URL AUTH_URL MANAGEMENT_URL)
      MIGRATE_ENV=(DATABASE_URL)
      MIGRATE_ENTRYPOINT=/app/financial-migrate
      MIGRATE_ARGS=(up)
      # Sem S3_ENDPOINT o serviço roda sem anexos; com ele, todas as S3_* vão juntas.
      RUNTIME_ENV='{DATABASE_URL: env.DATABASE_URL, AUTH_API_URL: env.AUTH_URL, MANAGEMENT_SERVICE_URL: env.MANAGEMENT_URL,
        GIN_MODE: "release"}
        + (if (env.S3_ENDPOINT // "") == "" then {} else {
            S3_ENDPOINT: env.S3_ENDPOINT, S3_ACCESS_KEY: env.S3_ACCESS_KEY, S3_SECRET_KEY: env.S3_SECRET_KEY,
            S3_BUCKET: env.S3_BUCKET, S3_REGION: env.S3_REGION, S3_USE_SSL: "true"} end)'
      ;;
    *)
      echo "::error::serviço desconhecido: $SERVICE" >&2
      exit 1
      ;;
  esac
}

image_ref() {
  local version
  version=$(jq -er --arg k "services/$SERVICE" '.[$k]' "$MANIFEST")
  echo "$GCP_REGION-docker.pkg.dev/$GCP_PROJECT_ID/$ARTIFACT_REPO/$SERVICE:$version"
}

build_and_push() {
  local image=$1
  echo "Construindo $image"
  docker build -t "$image" "services/$SERVICE"
  docker push "$image"
}

# Campo do serviço no Cloud Run; vazio se o serviço ainda não existe. Outros erros abortam.
describe() {
  local format=$1 err="$TMP_DIR/describe.err"
  if gcloud run services describe "$SERVICE" --region "$GCP_REGION" --format="$format" 2>"$err"; then
    return
  fi
  if grep -qE 'Cannot find service|could not be found|NOT_FOUND' "$err"; then
    return
  fi
  cat "$err" >&2
  return 1
}

check_required() {
  local name
  for name in "${REQUIRED[@]}"; do
    if [[ -z "${!name:-}" ]]; then
      echo "::error::$SERVICE: variável $name vazia (secret ausente ou serviço dependente sem URL)" >&2
      exit 1
    fi
  done
}

migrate() {
  local image=$1 name env_flags=()
  # `-e NOME` sem valor: o docker lê do ambiente, o segredo não vai para a linha de comando.
  for name in "${MIGRATE_ENV[@]}"; do
    env_flags+=(-e "$name")
  done
  echo "Migrando $SERVICE com $image"
  docker run --rm "${env_flags[@]}" --entrypoint "$MIGRATE_ENTRYPOINT" "$image" "${MIGRATE_ARGS[@]}"
}

deploy() {
  local image=$1 env_file="$TMP_DIR/env.yaml"
  touch "$env_file"
  chmod 600 "$env_file"
  # JSON é YAML válido; o jq escapa vírgulas, dois-pontos e aspas dos segredos.
  jq -n "$RUNTIME_ENV" >"$env_file"
  echo "Implantando $SERVICE com $image"
  gcloud run deploy "$SERVICE" --image "$image" --region "$GCP_REGION" --port "$PORT" \
    --allow-unauthenticated --env-vars-file "$env_file" --quiet
}

write_url() {
  local url
  url=$(describe 'value(status.url)')
  echo "$SERVICE: ${url:-<não implantado>}"
  echo "url=$url" >>"$GITHUB_OUTPUT"
}

main() {
  configure
  local image current
  image=$(image_ref)

  current=$(describe 'value(spec.template.spec.containers[0].image)')
  if [[ "$current" == "$image" && "$FORCE" != "true" ]]; then
    echo "$SERVICE já roda $image; pulando."
    write_url
    return
  fi

  check_required
  build_and_push "$image"
  migrate "$image"
  deploy "$image"
  write_url
}

main
