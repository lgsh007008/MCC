#!/usr/bin/env bash
# 生产发布（技术方案 §9.5）：备份 → 拉镜像 → 迁移 → 重建应用 → 清理旧镜像。
# 用法：deploy.sh <image-tag>（由 GitHub Actions 传入 git tag）
# 两环境通用：自动检测 deploy/docker-compose.caddy.yml 是否存在——
#   香港（HTTPS 入口）存在则叠加 caddy 编排，内地（IP 直出）不存在则只跑主编排。
#   检测而非硬编码，避免内地误拉 caddy，也避免香港发版时 --remove-orphans 删掉 caddy。
set -euo pipefail
cd /opt/mcc
TAG="${1:?用法: deploy.sh <tag>}"
COMPOSE_ARGS=(--env-file .env.prod -f docker-compose.prod.yml)
if [ -f deploy/docker-compose.caddy.yml ]; then
  COMPOSE_ARGS+=(-f deploy/docker-compose.caddy.yml)
fi
compose() { docker compose "${COMPOSE_ARGS[@]}" "$@"; }

# 分阶段计时（排查发布耗时）：写入 deploy/last-deploy.log，便于事后定位瓶颈
T0=$(date +%s)
mark() { printf '[deploy %s] %s 累计=%ss\n' "$(date +%H:%M:%S)" "$1" "$(( $(date +%s) - T0 ))" | tee -a deploy/last-deploy.log; }
: > deploy/last-deploy.log
mark "开始（tag=$TAG）"

# 记录当前版本，保证后续手动 compose 命令与本次发布一致
if grep -q '^IMAGE_TAG=' .env.prod; then
  sed -i "s|^IMAGE_TAG=.*|IMAGE_TAG=${TAG}|" .env.prod
else
  printf 'IMAGE_TAG=%s\n' "$TAG" >> .env.prod
fi

# 先保证数据库在跑，再备份（首次部署时库是空的，备份同样无害）。
# 注意：compose ps 的 --status 不接受 healthy（返回空导致误判），健康状态须用 inspect 读。
compose up -d postgres redis
pg_ready() {
  local cid
  cid="$(compose ps -q postgres)"
  [ -n "$cid" ] && [ "$(docker inspect -f '{{.State.Health.Status}}' "$cid" 2>/dev/null || true)" = "healthy" ]
}
for _ in $(seq 1 30); do
  pg_ready && break
  sleep 2
done
if pg_ready; then
  ./deploy/backup.sh
  mark "备份完成"
else
  # 发布前备份是硬步骤（技术方案 §9.5）：数据库不就绪则中止，不带病发布
  echo "postgres 未就绪，中止发布" >&2
  exit 1
fi

# 一次性编号重排（幂等）：先停应用避免写入；失败则恢复旧容器并中止发布。
# 作用：把旧格式单号统一为 CT-/SO-/FN-，与新代码同批切换（1-产品文档.md 五）。
compose stop web server
if ! ./deploy/renumber-codes.sh; then
  echo "编号重排失败，恢复旧容器" >&2
  # 此时尚未拉取新镜像，用 docker start 原容器恢复旧代码
  docker start mcc-web-1 mcc-server-1 || true
  exit 1
fi
mark "编号重排完成"

# 只拉应用镜像：postgres / redis 用固定 tag 且已在本机，每次 pull 都会请求 docker.io，
# 服务器镜像加速器不可用时（TLS 超时）会让整次发布卡在拉取阶段。
compose pull server web
mark "镜像拉取完成"
# 迁移只向前（技术方案 §9.4）；失败即中止，不进入 rebuild
compose run --rm --no-deps server pnpm --filter @mcc/db exec prisma migrate deploy
mark "迁移完成"
compose up -d --remove-orphans
mark "容器重建完成"

# 清掉全部未使用镜像（运行中容器的镜像不会被删）：40G 系统盘按 7 天累积历史版本会打满，
# redis 因磁盘满无法落盘（MISCONF）会拒绝写入，限流计数失败导致全站接口 500（2026-11-16 事故）
docker image prune -af >/dev/null
compose ps
