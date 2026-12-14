#!/usr/bin/env bash
# Despliega la build de producción del frontend (Angular) en CloudPanel (Infra 04 / SSA-27).
#
# Uso en la VPS (con juanjoadmin):
#   sudo bash /home/pygmalion-api-tera-pi/tera-pi/deploy/deploy-frontend.sh /tmp/epictenes-frontend.tar.gz
set -euo pipefail

ARCHIVE="${1:-/tmp/epictenes-frontend.tar.gz}"
SITE_USER="pygmalion-tera-pi"
SITE_GROUP="pygmalion-tera-pi"
TARGET_DIR="/home/${SITE_USER}/htdocs/tera-pi.pygmalion.cloud"
STAGE_DIR="$(mktemp -d /tmp/epictenes-frontend-stage.XXXXXX)"

cleanup() {
  rm -rf "${STAGE_DIR}"
}
trap cleanup EXIT

if [[ ! -f "${ARCHIVE}" ]]; then
  echo "ERROR: No se encuentra el archivo ${ARCHIVE}" >&2
  exit 1
fi

echo "==> Extrayendo build en carpeta temporal"
tar -xzf "${ARCHIVE}" -C "${STAGE_DIR}"

if [[ ! -f "${STAGE_DIR}/index.html" ]]; then
  echo "ERROR: El archivo no contiene index.html en la raíz." >&2
  exit 1
fi

echo "==> Publicando en ${TARGET_DIR}"
mkdir -p "${TARGET_DIR}"
find "${TARGET_DIR}" -mindepth 1 -maxdepth 1 -exec rm -rf {} +
cp -a "${STAGE_DIR}/." "${TARGET_DIR}/"
chown -R "${SITE_USER}:${SITE_GROUP}" "${TARGET_DIR}"
find "${TARGET_DIR}" -type d -exec chmod 755 {} +
find "${TARGET_DIR}" -type f -exec chmod 644 {} +

rm -f "${ARCHIVE}"

echo "==> Comprobando https://tera-pi.pygmalion.cloud"
HTTP_CODE="$(curl -fsS -o /dev/null -w '%{http_code}' https://tera-pi.pygmalion.cloud)"
echo "    OK: HTTP ${HTTP_CODE}"
