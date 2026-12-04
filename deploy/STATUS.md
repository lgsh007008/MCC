# 部署状态快照

> 本文件是运维状态的**当前真相**：每次发版、切换环境、证书变更后更新。
> 部署步骤与逐条判据见 [`.商业推广/migrate-hk.md`](../.商业推广/migrate-hk.md)；技术约定见 [`.AAAdocs/3-技术方案.md`](../.AAAdocs/3-技术方案.md) §9.5。本文件只记现状，不重复步骤。
>
> 最后更新：2026-12-04

## 一、环境一览

| 环境 | 用途 | 公网 IP | 访问地址 | 代码版本 | 入口 |
| --- | --- | --- | --- | --- | --- |
| 香港内测 | 邀请制试用 | `47.239.75.77` | `https://hepaios.cn` | `v0.11.0` | Caddy（80/443） |
| 内地 | 备案服务器 | `59.110.164.143` | `http://59.110.164.143` | `v0.4.0` | web 直出（`WEB_PORT=80`） |

- 香港租户子域：`https://meihao.hepaios.cn`（TN-00001 梅好木业）、`https://sulin.hepaios.cn`（TN-00002 包装演示，木包装租户落地页）
- 香港数据库 schema 56 条迁移（v0.11.0 无新增迁移）；内地 43 条迁移（v0.4.0），下次内地发版追平。
- 2026-12-01 已把内地数据整库导入香港，业务数据一致；2026-12-02 香港 v0.6.0、v0.7.0 发布前均已备份。
- 2026-12-02 香港发布 v0.6.0：租户子域、菜单设置、账号邀请、品牌换标；3 个迁移已应用，主站与租户子域登录页均 200。
- 2026-12-02 香港发布 v0.7.0：租户主题色、品牌与域名完整预览、角色权限按模块收敛、审计两级筛选；1 个迁移（`tenant_theme_palette`）已应用，主站、租户子域与平台登录页均 200。
- 2026-12-02 香港发布 v0.8.0：租户首页模式（`GENERIC` / `MODULE`）与 TN-00001 经营工作台首页；2 个迁移（`sawmill_workbench_extension`、`tenant_home_mode`）已应用，主站、租户子域与租户公开接口均 200。
- 2026-12-03 香港发布 v0.9.0：团标业务模块、角色数据范围（按归属人收窄）、落地页改版；5 个迁移（`group_standard`、`tenant_home_tab_title`、`role_data_scopes`、`business_owner_fields`、`p3_data_scope_owners`）已应用，主站、租户子域登录页与 `<IP>/api/v1/health` 均 200。
- 2026-12-04 香港发布 v0.10.0 / v0.10.1：账号姓名维护、租户品牌浏览器标题与 favicon、标签页刷新、合作流程移动端居中时间线；无新增迁移。
- 2026-12-04 香港发布 v0.11.0：木包装页由主域迁为 02 租户落地页（`sulin.hepaios.cn`）、关闭自助注册入口（`/register` 307 → `/login`）、主域旧 `/solutions/wood-packaging` 返回 404；子域页支持「查看独立站点」入口；无新增迁移。验证：主站、`sulin` 子域、`/api/v1/health` 均 200，旧页 404，注册页 307。
- `hepaios.com` 未注册、未解析；备案通过后再作为正式主域

## 二、登录方式

| 环境 | 私钥 | 命令 |
| --- | --- | --- |
| 香港 | `C:\Users\LGS\.ssh\mcc-hk.pem` | `ssh -i C:\Users\LGS\.ssh\mcc-hk.pem root@47.239.75.77` |
| 内地 | `C:\Users\LGS\.ssh\mcc_deploy` | `ssh -i C:\Users\LGS\.ssh\mcc_deploy root@59.110.164.143` |

代码目录均为 `/opt/mcc`（仓库 git clone）。香港已配置 `mcc` 快捷命令（自动带上 caddy 编排文件）。

## 三、容器清单

**香港（5 个）**：`postgres`、`redis`、`server`、`web`、`caddy`

**内地（4 个）**：`postgres`、`redis`、`server`、`web`

两地 `postgres` / `redis` 用官方镜像；`server` / `web` 镜像来自 ACR，命名空间见第七节。

## 四、证书

| 项 | 值 |
| --- | --- |
| 签发方式 | acme.sh · Let's Encrypt · DNS-01（阿里云 RAM 子账号仅 DNS 权限） |
| 覆盖域名 | `hepaios.cn`、`*.hepaios.cn` |
| 文件位置 | 服务器 `/opt/mcc/certs/hepaios.cn.crt`、`hepaios.cn.key` |
| 到期时间 | 2027-03-01 |
| 自动续期 | acme.sh 自带 cron（每日 02/08/14/20 点检查），续期后自动重启 `mcc-caddy-1` |
| 检查命令 | `~/.acme.sh/acme.sh --list` |

内地暂未启用域名与 HTTPS，无证书。

## 五、常用命令

```bash
# 香港（mcc 已含 caddy 编排）
mcc ps
mcc logs -f --tail=100 server
mcc up -d
mcc run --rm --no-deps server pnpm --filter @mcc/db exec prisma migrate deploy

# 内地（手动带 compose 文件）
cd /opt/mcc
docker compose --env-file .env.prod -f docker-compose.prod.yml ps

# 两地通用
cd /opt/mcc && ./deploy/backup.sh      # 手动备份
df -h / && free -h                     # 资源
```

## 六、发版方式

- 镜像仓库：阿里云 ACR 个人版（免费额度内），一次构建两地可取
- 香港拉取实测：249MB 镜像 73 秒（约 3.4 MB/s，入方向不受 2 Mbps 限制）
- 触发方式：`git push` 一个 `v*` tag；或用 Actions → Deploy → Run workflow 手动指定 tag
- 无仓库兜底：本地 `docker build` → `docker save` → `scp` → `docker load`（见技术方案 §9.5 发版方式）

### 6.1 部署目标切换（hk ↔ prod）

目标由 GitHub 仓库变量 `DEPLOY_TARGET` 决定，取值只能是小写 `hk` 或 `prod`，与同名 Environment 一一对应，每个 Environment 各自持有 `SSH_HOST` / `SSH_USER` / `SSH_PRIVATE_KEY`。

**切到内地（迁回后执行）：**

1. 打开仓库 `github.com/lgsh007008/MCC`
2. Settings → 左侧 Secrets and variables → Actions
3. 切到 Variables 标签页 → `DEPLOY_TARGET` 右侧铅笔图标 → 值改为 `prod` → 保存

改完立即生效，下一次推 tag 就发到内地。workflow、密钥、代码均不用改。

**切换时机（不要提前）：**

```
香港导出 → 覆盖内地库 → 切 DNS 到内地 → 验证可访问 → 最后改 DEPLOY_TARGET=prod
```

提前切会让新版本发到内地而香港仍跑旧版，回程导入数据时 schema 可能分叉。

**临时发另一台（不改变量）：**

Actions → Deploy → Run workflow → 填 tag → `target` 填 `hk` 或 `prod` → 运行。workflow 取值 `${{ inputs.target || vars.DEPLOY_TARGET }}`，手动输入优先。

**前置条件（首次配置时）：** 仓库级 Secrets 中只保留 4 条 ACR 凭证；`SSH_*` 三条必须只存在于 `hk` / `prod` 两个 Environment 内。仓库级若残留同名 secret，环境未命中时会回落，可能误发另一台。

## 七、关键配置与注意事项

| 项 | 说明 |
| --- | --- |
| ACR | `crpi-fxqkmlusk0ccjryy.cn-beijing.personal.cr.aliyuncs.com`，命名空间 `meihaomcc` |
| 环境变量 | 服务器 `/opt/mcc/.env.prod`（chmod 600，不入库）；模板 [env.prod.example](./env.prod.example) |
| 子域生效条件 | `TENANT_BASE_DOMAIN` 必须同时写进 `.env.prod` 和 `docker-compose.prod.yml` 的 `server.environment`，只写前者容器读不到 |
| 品牌预览域名 | web 构建期变量 `NEXT_PUBLIC_TENANT_BASE_DOMAIN` 决定运营品牌预览中的完整子域地址；当前 v0.7.0 未注入，预览显示占位域名，不影响子域功能与保存 |
| Caddy 编排 | 文件在 `deploy/docker-compose.caddy.yml`；`deploy.sh` 与 `mcc` 快捷命令会自动检测叠加。手动执行 compose 时须带 `-f deploy/docker-compose.caddy.yml`，且 `docker-compose.prod.yml` 必须在第一个 `-f`（相对路径以项目根解析） |
| 欠费风险 | ECS 欠费会直接停机（2026-12-01 发生一次），建议开启余额提醒或自动续费 |
| 备份 | 每日 03:00 cron，`/opt/mcc/backups`，保留 14 天 |
| 数据流向 | 香港为内测期唯一写入方；回程时整库覆盖内地（先备份再覆盖），不做双库合并 |
