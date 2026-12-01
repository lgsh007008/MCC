# 香港先行与域名切换执行手册（合拍 · hepaios）

> 适用：品牌与域名调整后，先把 MCC 部署到香港服务器跑内测，等 `hepaios.com` 备案通过再整库迁回境内。
> 读者：执行者（AI 或人）。每一步都有【命令】与【判据】，判据不满足就停下，不要往下走。
> 最后更新：2026-12-01（阶段 0–3 已在香港服务器落地验证，含 DNS-01 泛证书与 Caddy）

---

## 0. 一页看懂

### 0.1 目标

在不依赖备案的前提下，让「合拍」尽快有一个能访问、能邀请客户试用的站点；同时不耽误 `hepaios.com` 的备案，备案通过后平滑迁回境内。

### 0.2 当前进度

| 项 | 状态 |
| --- | --- |
| 香港 ECS（2 核 2G / 2 Mbps / 中国香港） | ✅ 已购买（公网 IP 由执行者本地保管，不写入仓库） |
| `hepaios.cn` | ✅ 已购买 |
| `hepaios.cn` 实名认证 | ✅ 已完成 |
| `hepaios.com` | ⬜ 待注册（备案要用，**注册后不解析**） |
| 代码仓库（私有） | ✅ `github.com/lgsh007008/MCC` |
| 最新可用 tag | ✅ `v0.4.0` |
| 镜像仓库 ACR | ❌ 个人版不再免费 → 统一本地构建分发 |
| 香港环境初始化 | ✅ 已完成（时区/Docker/swap/fail2ban/Deploy Key/`.env.prod`） |
| 镜像上机 | ✅ 已完成（v0.4.0 运行中） |
| `hepaios.cn` 解析与证书 | ✅ 已完成（泛解析 + Let's Encrypt 泛证书 + Caddy） |
| 品牌文案改版（万木客 → 合拍） | ✅ 已完成（线上标题为「合拍」） |
| 每日备份 cron | ✅ 已配置（每日 03:00，保留 14 天） |
| `wanmuke.com` 备案 | ⏳ 管局审核中，约 11 个工作日 |

### 0.3 整体链路

```
开发机 ──git push──► GitHub（私有仓库）
                        │ 打 tag v* 触发 CI
                        ▼
              GitHub Actions 构建镜像
                        │ push
                        ▼
              阿里云 ACR（北京，个人版）
                        │ docker pull
                        ▼
              香港 ECS（只运行，不构建）
                        │ web:3000 → Caddy:80/443
                        ▼
                 hepaios.cn（内测）
                        │ 备案通过后
                        ▼
              境内 ECS（正式）＋ hepaios.com
```

### 0.4 阶段一览

| 阶段 | 内容 | 产出 |
| --- | --- | --- |
| 0 | 前置检查 | 控制台配置正确、本机私钥可用 |
| 1 | 服务器初始化 | Docker、swap、Deploy Key、代码、`.env.prod` |
| 2 | 镜像与启动 | 容器运行、数据库迁移完成、IP 可访问 |
| 3 | 域名与 HTTPS | `hepaios.cn` 泛解析 + 泛证书 + Caddy |
| 4 | 运维 | 每日备份、发版流程、证书续期 |
| 5 | 备案与切换 | `hepaios.com` 备案、切境内、`.cn` 301 |
| 6 | 回程 | 整库从香港覆盖到境内 |
| 7 | 回滚 | 每个阶段都有退路 |
| 8 | 验收 | 去程 / 回程两套清单 |
| 9 | 合规边界 | 哪些事香港阶段不能做 |
| 10 | 收口 | 旧域名处置、品牌文案、遗留技术项 |

---

## 1. 决策与原则

### 1.1 决策摘要

| 项 | 结论 |
| --- | --- |
| 中文品牌 | **合拍**（英文 HEPAIOS） |
| 正式域名 | **hepaios.com**（备案通过后作为主域） |
| 临时域名 | **hepaios.cn**（解析香港，只做内测入口） |
| 旧域名 | `wanmuke.com` 已废弃；其备案在审，**不撤回、不解析、不动** |
| 香港定位 | 开发 + 邀请制试用；不公开推广、不收费、不上小程序 |
| 镜像来源 | **本地构建 → 传输 → 服务器 `docker load`**；服务器不构建（2G 会 OOM）。规则见 `3-技术方案.md` §9.5「发版方式」 |
| 备案路线 | 等 `wanmuke` 出结果 → 立即提交 `hepaios.com` 新增网站备案 |
| 主库 | 香港（临时期唯一写入方）；回程整库覆盖境内，不做双库合并 |

### 1.2 六条原则

1. **`hepaios.com` 在备案通过前不解析**。备案审核中被发现网站已开通，会被驳回。
2. **临时期内测一律走 `hepaios.cn`**，只发邀请链接；不印名片、不做二维码、不公开推广。
3. **`hepaios.cn` 永远不要解析到境内服务器**。一旦指向境内就必须备案；只指香港则不需要。
4. **同一时刻只有一个主库**。香港期间真实业务只写香港；境内停写或仅供查询。
5. **两地必须跑同一个 git tag**。schema 不一致会导致回程 restore 后 `prisma migrate deploy` 失败。
6. **服务器只运行、不构建**。2 核 2G 跑 Postgres + Redis + NestJS + Next.js 已接近内存上限，构建必然 OOM。

---

## 2. 域名三阶段

| 阶段 | 访问地址 | `hepaios.com` 解析 | 用途 |
| --- | --- | --- | --- |
| ① 现在起 | `http://IP` → 后切 `hepaios.cn`（含租户子域） | 不解析 | 开发、邀请制试点 |
| ② 提交 hepaios 备案期间 | 继续 `hepaios.cn` | 不解析 | 等审批，客户不用换地址 |
| ③ 备案通过后 | `hepaios.com` → 境内 | 恢复解析 | 正式站；`hepaios.cn` 301 收口 |

---

## 3. 变量清单

| 变量 | 值 / 说明 |
| --- | --- |
| `HK_IP` | 香港 ECS 公网 IP（执行时从控制台取，不写入仓库） |
| `CN_IP` | 境内 ECS 公网 IP（备案服务器） |
| `REPO_SSH` | `git@github.com:lgsh007008/MCC.git` |
| `TAG` | `v0.4.0` |
| `ACR_REGISTRY` | `crpi-fxqkmlusk0ccjryy.cn-beijing.personal.cr.aliyuncs.com` |
| `ACR_NAMESPACE` | `meihaomcc` |
| `TEMP_DOMAIN` | `hepaios.cn` |
| `MAIN_DOMAIN` | `hepaios.com` |
| `LOCAL_KEY` | `C:\Users\LGS\.ssh\mcc-hk.pem` |
| `SERVER_DEPLOY_KEY` | `/root/.ssh/mcc-hk-deploy`（阶段 1 生成） |
| `ALI_KEY` / `ALI_SECRET` | 阿里云 RAM 子账号（仅 DNS 权限，用于泛域名证书） |

> 凭据只放本机与服务器，`chmod 600`，不入库、不进对话。

---

## 阶段 0 · 前置检查（服务器已购）

### 0.1 控制台核对

| 项 | 应为 | 不满足怎么办 |
| --- | --- | --- |
| 实例状态 | 运行中 | 等待启动完成 |
| 地域与可用区 | 中国香港 | **不能改**，选错只能重建 |
| 公网 IP | 已分配 | 未分配则绑定弹性公网 IP |
| 安全组入方向 | `22`、`80`、`443` | 补规则；**删除 RDP 3389** |
| 带宽 | 2 Mbps（当前） | 见 0.3 的可选优化 |
| 系统盘 | 40 GB 及以上 | 不足可在线扩容 |

### 0.2 本机私钥

```powershell
icacls "C:\Users\LGS\.ssh\mcc-hk.pem" /inheritance:r /grant:r "$env:USERNAME:(R)"
```

**判据**：命令无报错，后续 `ssh -i` 不再提示 `UNPROTECTED PRIVATE KEY FILE`。

### 0.3 可选但强烈建议：临时把带宽改为「按使用流量」

2 Mbps 下两个镜像（合计约 1 GB）拉取可能要一小时以上，且容易超时中断。

- 阿里云控制台 → 实例 → 网络与安全 → 带宽 → 计费方式改「按使用流量」，峰值设 100 Mbps；
- 内测量很小，按 GB 计费通常比固定带宽更便宜，速度提升几十倍；
- 若不改，则必须接受首次部署慢，并准备重试。

---

## 阶段 1 · 服务器初始化

### 1.1 登录

```powershell
ssh -i C:\Users\LGS\.ssh\mcc-hk.pem root@<HK_IP>
```

**判据**：出现 `root@iZ...:~#` 提示符；`hostnamectl` 显示 `Ubuntu 22.04`。

### 1.2 基础环境

```bash
timedatectl set-timezone Asia/Shanghai
apt-get update && apt-get install -y git curl
curl -fsSL https://get.docker.com | sh
systemctl enable --now docker
docker compose version
```

**判据**：`docker compose version` 输出 `v2.x`；`date` 为 CST 时间。

### 1.3 加 2G swap（2G 内存保底）

```bash
fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
free -h
```

**判据**：`free -h` 的 Swap 行显示 2.0Gi。

> 注意：有了 swap 也不在服务器上构建，只用于防止运行期偶发内存峰值把进程杀掉。

### 1.4 不用 ufw 的原因

Docker 发布端口时会直接写 iptables，**绕过 ufw 规则**，所以 ufw 给人“已防护”的错觉，实际不生效。

真正的边界是**阿里云安全组**：只放行 22 / 80 / 443，其余全部拒绝。若要防爆破，单独装 fail2ban 即可：

```bash
apt-get install -y fail2ban
systemctl enable --now fail2ban
```

**判据**：`systemctl status fail2ban` 为 active。

### 1.5 生成 Deploy Key（服务器 → GitHub）

私钥只在服务器上，公钥给用户贴到 GitHub。

```bash
ssh-keygen -t ed25519 -C "mcc-hk-deploy" -f /root/.ssh/mcc-hk-deploy -N ""
cat /root/.ssh/mcc-hk-deploy.pub

cat > /root/.ssh/config <<'EOF'
Host github.com
  HostName github.com
  User git
  IdentityFile /root/.ssh/mcc-hk-deploy
  IdentitiesOnly yes
EOF
chmod 600 /root/.ssh/config
```

**人工步骤**：把上一步输出的公钥贴到 GitHub → 仓库 `lgsh007008/MCC` → Settings → Deploy keys → Add deploy key，**不勾** Allow write access。

**判据**：

```bash
ssh -T git@github.com
# 期望：Hi lgsh007008/MCC! You've successfully authenticated, but GitHub does not provide shell access.
```

### 1.6 拉取代码

```bash
mkdir -p /opt/mcc && cd /opt/mcc
git clone git@github.com:lgsh007008/MCC.git .
git checkout v0.4.0
chmod +x deploy/*.sh
```

**判据**：`git describe --tags` 输出 `v0.4.0`；`ls deploy` 能看到 `deploy.sh`、`backup.sh`。

### 1.7 配置 `.env.prod`

```bash
cd /opt/mcc
cp deploy/env.prod.example .env.prod
chmod 600 .env.prod
openssl rand -hex 24   # POSTGRES_PASSWORD
openssl rand -hex 48   # JWT_SECRET
```

首次启动（还没上 Caddy）用下面这份：

```
ACR_REGISTRY=crpi-fxqkmlusk0ccjryy.cn-beijing.personal.cr.aliyuncs.com
ACR_NAMESPACE=meihaomcc
IMAGE_TAG=v0.4.0
POSTGRES_USER=mcc
POSTGRES_PASSWORD=<openssl 生成值>
POSTGRES_DB=mcc
JWT_SECRET=<openssl 生成值>
LOG_LEVEL=info
TENANT_BASE_DOMAIN=
TENANT_PUBLIC_BASE_URL=
UPLOAD_DIR=/data/uploads
WEB_PORT=80
```

> 此时子域功能关闭（基域为空），主站登录/注册正常，这是设计好的降级行为。

**判据**：`grep -c 'replace-with' .env.prod` 输出 `0`。

### 1.8 compose 快捷命令

```bash
cat > /usr/local/bin/mcc <<'EOF'
#!/usr/bin/env bash
cd /opt/mcc
exec docker compose --env-file .env.prod -f docker-compose.prod.yml "$@"
EOF
chmod +x /usr/local/bin/mcc
```

**判据**：`mcc config | head` 能解析出配置。

---

## 阶段 2 · 镜像与启动

> 服务器不构建。**当前 ACR 不可用，直接走 2.2 本地构建传输**；2.1 保留给将来仓库恢复时使用。规则见 `3-技术方案.md` §9.5「发版方式」。

### 2.1 路径 A：从 ACR 拉取（当前不可用，仅备用）

需要阿里云「容器镜像服务 → 访问凭证」里的用户名与固定密码。

```bash
docker login --username=<ACR_USERNAME> crpi-fxqkmlusk0ccjryy.cn-beijing.personal.cr.aliyuncs.com
docker compose --env-file .env.prod -f docker-compose.prod.yml pull server web
```

**判据**：两个镜像拉取完成；`docker images | grep meihaomcc` 能看到 server 与 web 的 `v0.4.0`。

> 2 Mbps 下可能耗时很长。若超过 40 分钟或反复超时，先按 0.3 改带宽，或改用路径 B。

### 2.2 路径 B：本地构建 + 传输（当前默认）

在开发机（Windows，已装 Docker 29.x）执行：

```powershell
cd e:\MCC
docker build -f apps/server/Dockerfile -t crpi-fxqkmlusk0ccjryy.cn-beijing.personal.cr.aliyuncs.com/meihaomcc/server:v0.4.0 .
docker build -f apps/web/Dockerfile --build-arg API_INTERNAL_URL=http://server:3001 -t crpi-fxqkmlusk0ccjryy.cn-beijing.personal.cr.aliyuncs.com/meihaomcc/web:v0.4.0 .
docker save -o mcc-images-v0.4.0.tar crpi-fxqkmlusk0ccjryy.cn-beijing.personal.cr.aliyuncs.com/meihaomcc/server:v0.4.0 crpi-fxqkmlusk0ccjryy.cn-beijing.personal.cr.aliyuncs.com/meihaomcc/web:v0.4.0
scp mcc-images-v0.4.0.tar root@<HK_IP>:/opt/mcc/
```

服务器上：

```bash
cd /opt/mcc
docker load -i mcc-images-v0.4.0.tar
docker images | grep meihaomcc
```

**判据**：本地构建无报错；服务器 `docker images` 出现两个 `v0.4.0` 镜像。

> `docker save` 产物约 1 GB，注意磁盘余量与传输耗时。

### 2.3 起数据库与缓存

```bash
mcc up -d postgres redis
sleep 10
docker inspect -f '{{.State.Health.Status}}' "$(mcc ps -q postgres)"
```

**判据**：输出 `healthy`。

### 2.4 执行数据库迁移

```bash
mcc run --rm --no-deps server pnpm --filter @mcc/db exec prisma migrate deploy
```

**判据**：输出 `All migrations have been successfully applied.`

### 2.5 灌种子数据（可选）

```bash
mcc run --rm --no-deps server pnpm --filter @mcc/server run seed
```

**判据**：`mcc exec postgres psql -U mcc -d mcc -c '\dt'` 能看到业务表。

> 若生产镜像不含 `tsx` 导致 seed 失败：跳过，改为在页面上完成初始化；或在本机连远程库执行 seed。

### 2.6 启动并验证

```bash
mcc up -d
mcc ps
curl -I http://127.0.0.1
```

**判据**：容器全部 `running`；`curl` 返回 `HTTP/1.1 200`；浏览器打开 `http://<HK_IP>` 能看到首页。

---

## 阶段 3 · 域名与 HTTPS

### 3.1 前置

| 条件 | 说明 |
| --- | --- |
| `hepaios.cn` 实名完成 | 未实名会被 `serverHold`，解析不生效 |
| 品牌文案已改 | 否则首页仍是「万木客」，配域名没有意义（见 10.2） |
| 阿里云 RAM 子账号 | 需 `AliyunDNSFullAccess`，供 acme.sh 做 DNS-01 |

### 3.2 泛解析

| 记录类型 | 主机记录 | 记录值 |
| --- | --- | --- |
| A | `@` | `<HK_IP>` |
| A | `*` | `<HK_IP>` |

`*` 让任何租户前缀（`meihao.hepaios.cn`）都命中同一 IP，新增租户不必改 DNS；未知子域由应用层显示中性提示页。

**判据**：`nslookup hepaios.cn` 与 `nslookup meihao.hepaios.cn` 均返回香港 IP。

### 3.3 泛域名证书（Let's Encrypt · DNS-01）

阿里云免费 DV 证书**不支持泛域名**；用 acme.sh 免费签发，90 天自动续期。

```bash
curl https://get.acme.sh | sh -s email=<你的邮箱>
export Ali_Key=<ALI_KEY>
export Ali_Secret=<ALI_SECRET>
mkdir -p /opt/mcc/certs

~/.acme.sh/acme.sh --issue --dns dns_ali -d hepaios.cn -d '*.hepaios.cn' \
  --key-file /opt/mcc/certs/hepaios.cn.key \
  --fullchain-file /opt/mcc/certs/hepaios.cn.crt \
  --reloadcmd "docker restart mcc-caddy-1"
```

**判据**：`ls -l /opt/mcc/certs/` 有 `.crt` 与 `.key`；`~/.acme.sh/acme.sh --list` 有该证书。

### 3.4 加 Caddy 反代

> **踩坑提醒**：`TENANT_BASE_DOMAIN` 只写进 `.env.prod` 不会生效。`docker-compose.prod.yml` 的 `server.environment` 必须显式声明 `TENANT_BASE_DOMAIN` 与 `TENANT_PUBLIC_BASE_URL`，否则容器内读不到，子域识别永远返回 `isTenantHost:false`。确认命令：
>
> ```bash
> docker exec mcc-server-1 printenv | grep TENANT
> ```
>
> 缺变量就在 compose 的 `server.environment` 下补两行后 `mcc up -d server`（v0.4.0 仓库版本已包含，旧版需手补）。

`WEB_PORT` 从 80 改为 8080（80 让给 Caddy）：

```bash
sed -i 's/^WEB_PORT=.*/WEB_PORT=8080/' /opt/mcc/.env.prod
sed -i 's/^TENANT_BASE_DOMAIN=.*/TENANT_BASE_DOMAIN=hepaios.cn/' /opt/mcc/.env.prod
sed -i 's|^TENANT_PUBLIC_BASE_URL=.*|TENANT_PUBLIC_BASE_URL=https://hepaios.cn|' /opt/mcc/.env.prod
```

`deploy/docker-compose.caddy.yml`（随仓库提供，已在库内，无需手写）：

```yaml
services:
  caddy:
    image: caddy:2-alpine
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./deploy/Caddyfile:/etc/caddy/Caddyfile:ro
      - ./certs:/certs:ro
    depends_on:
      - web
```

> Compose 的相对路径以「第一个 `-f` 文件所在目录」（仓库根 `/opt/mcc`）为基准，所以写 `./deploy/Caddyfile` 而不是 `./Caddyfile`；调用时必须把 `docker-compose.prod.yml` 放在第一个 `-f`。

`deploy/Caddyfile`（随仓库提供，已在库内）：

```
hepaios.cn, *.hepaios.cn {
	tls /certs/hepaios.cn.crt /certs/hepaios.cn.key
	encode zstd gzip
	reverse_proxy web:3000
	header { HSTS / nosniff / Referrer-Policy }
}
```

启动：

```bash
cd /opt/mcc
docker compose --env-file .env.prod -f docker-compose.prod.yml -f deploy/docker-compose.caddy.yml up -d
```

> `deploy/deploy.sh` 已改为自动检测：`deploy/docker-compose.caddy.yml` 存在则叠加，不存在则只跑主编排。香港发版无需额外参数，内地也不会误拉 Caddy。

**判据**：

1. `curl -I https://hepaios.cn` 返回 200；
2. `curl -I https://meihao.hepaios.cn/login` 返回 200；
3. `curl -I https://nope.hepaios.cn/login` 的页面渲染出「该企业不存在或已停用」（该提示由前端 JS 渲染，`curl` 只能看到空壳，**必须用浏览器确认**）；
4. 子域识别接口：`nope.hepaios.cn` 返回 `isTenantHost:true` + `tenantActive:false`，主站返回 `isTenantHost:false`：

```bash
curl -s --resolve nope.hepaios.cn:443:127.0.0.1 https://nope.hepaios.cn/api/v1/public/tenant-host
# 期望 {"isTenantHost":true,"tenantActive":false}
```

5. `curl -I http://hepaios.cn` 返回 308，`Location` 指向 HTTPS（Caddy 自动跳转）；
6. `openssl s_client -connect 127.0.0.1:443 -servername hepaios.cn` 的 SAN 含 `DNS:*.hepaios.cn, DNS:hepaios.cn`。

> 此后所有 compose 命令都要带 `-f docker-compose.caddy.yml`；`mcc` 快捷命令已升级为带两个 `-f`。

### 3.5 切换正式域时重复本节

只需三处：DNS 换 `hepaios.com`、证书重签 `hepaios.com`、`.env.prod` 两个变量改成 `hepaios.com`。

---

## 阶段 4 · 运行期运维

### 4.1 每日备份

```bash
crontab -e
# 加入：
0 3 * * * cd /opt/mcc && ./deploy/backup.sh >> /opt/mcc/deploy/backup.log 2>&1
```

**判据**：次日 `ls -lh /opt/mcc/backups/` 有新文件。

### 4.2 备份可恢复性抽查（每周）

```bash
LATEST=$(ls -t /opt/mcc/backups/*.sql.gz | head -1)
gunzip -c "$LATEST" | head -20
df -h
```

**判据**：`head` 输出包含建表语句；磁盘占用不持续增长（backup.sh 已自动保留 14 天）。

### 4.3 发布新版本

路径 A（仅当镜像仓库可用时）：

```bash
cd /opt/mcc
git fetch origin --tags --force
git checkout --force <新TAG>
./deploy/deploy.sh <新TAG>    # 备份 → 编号重排 → pull → 迁移 → 重建
```

路径 B（当前默认）：按 2.2 重新构建、传输、`docker load`，然后：

```bash
sed -i 's/^IMAGE_TAG=.*/IMAGE_TAG=<新TAG>/' /opt/mcc/.env.prod
cd /opt/mcc
mcc run --rm --no-deps server pnpm --filter @mcc/db exec prisma migrate deploy
docker compose --env-file .env.prod -f docker-compose.prod.yml -f docker-compose.caddy.yml up -d
```

**判据**：容器正常，页面功能已更新。

### 4.4 证书续期检查（每月）

```bash
~/.acme.sh/acme.sh --list
crontab -l | grep acme
```

### 4.5 日常排查

```bash
mcc ps
mcc logs -f --tail=100 server
mcc logs -f --tail=100 web
docker logs -f mcc-caddy-1
df -h
free -h
docker image prune -af
```

---

## 阶段 5 · `hepaios.com` 备案与切换

### 5.1 时点

| 事件 | 动作 |
| --- | --- |
| `wanmuke.com` 备案在审 | **什么都不做**，等结果（约 11 个工作日） |
| `wanmuke` 通过 | 主体备案已留档 → 立即提交 `hepaios.com` 的**新增网站备案** |
| `wanmuke` 被驳回 | 更好：按驳回原因直接重报 `hepaios.com`，省一个注销动作 |

`wanmuke` 这条网站备案可后续注销，不影响主体，也不影响 `hepaios.com`。

### 5.2 材料与填法

| 项 | 填什么 |
| --- | --- |
| 备案类型 | 新增网站备案（同一主体加网站） |
| 主体 | 洛阳捷跃信息科技有限公司（营业执照全称，括号全角） |
| 主体负责人 | 李国帅（河南规定必须是法定代表人） |
| 网站名称 | **合拍**（备选：捷跃合拍、洛阳捷跃信息科技） |
| 域名 | `hepaios.com`（只报主域，子域自动覆盖） |
| 网站服务内容 | **其他** 或 **企业官网**（不要选电子商务，会牵出经营性许可证） |
| 服务器 | 现有境内 ECS 的备案服务号（需包年包月剩余 ≥3 个月） |
| 域名实名 | 与法代一致即可（河南允许法代与主体名称二者之一） |

> 河南规则：单位名称含「信息科技」的，**每次备案只允许提交 1 个网站**。不影响以后有多个网站，只是要分多轮下单。

### 5.3 提交前必做

1. **确认 `hepaios.com` 没有任何 A 记录**（主域与子域都不能解析）；
2. 提交后 24 小时内完成工信部短信核验；
3. 审核期间保持 `hepaios.cn` 继续服务，不迁移。

**判据**：`nslookup hepaios.com` 无 A 记录返回。

### 5.4 通过后切换

```bash
# ① DNS：@ 与 * → <CN_IP>
# ② 境内机器按 3.3 重签 hepaios.com 泛证书
# ③ 环境变量
sed -i 's/^TENANT_BASE_DOMAIN=.*/TENANT_BASE_DOMAIN=hepaios.com/' /opt/mcc/.env.prod
sed -i 's|^TENANT_PUBLIC_BASE_URL=.*|TENANT_PUBLIC_BASE_URL=https://hepaios.com|' /opt/mcc/.env.prod
# ④ 重启
docker compose --env-file .env.prod -f docker-compose.prod.yml -f docker-compose.caddy.yml up -d
```

**判据**：`https://hepaios.com` 可访问；`https://meihao.hepaios.com/login` 可访问；数据完整；备案号可见可跳转。

### 5.5 `hepaios.cn` 收口

| 动作 | 说明 |
| --- | --- |
| 301 → `hepaios.com` | Caddy 增加 redirect 站点，保留至少 90 天 |
| 不解析境内 | `.cn` 全程只指香港或直接停解析 |
| 长期持有 | 作为防御域名续费，避免被抢注 |

```
hepaios.cn, *.hepaios.cn {
    redir https://hepaios.com{uri} permanent
}
```

---

## 阶段 6 · 回程：香港 → 境内

**前置**：境内无新写入；提前通知试点客户停机窗口。

### 6.1 香港侧冻结并导出

```bash
cd /opt/mcc
mcc stop web server
STAMP=$(date +%Y%m%d-%H%M%S)
mcc exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
  | gzip > /opt/mcc/backups/hk-final-${STAMP}.sql.gz
ls -lh /opt/mcc/backups/hk-final-${STAMP}.sql.gz
```

**判据**：文件存在且 > 0 字节。

### 6.2 传输到境内

```bash
scp /opt/mcc/backups/hk-final-*.sql.gz root@<CN_IP>:/opt/mcc/
```

**判据**：境内大小与香港一致。

### 6.3 境内先备份，再覆盖

```bash
cd /opt/mcc
./deploy/backup.sh
mcc stop web server
mcc exec -T postgres psql -U mcc -d postgres -c 'DROP DATABASE mcc WITH (FORCE);' -c 'CREATE DATABASE mcc;'
gunzip -c hk-final-*.sql.gz | mcc exec -T postgres psql -U mcc -d mcc
mcc run --rm --no-deps server pnpm --filter @mcc/db exec prisma migrate deploy
mcc up -d
```

**判据**：容器运行；迁移输出成功。

> 两端必须同为 `postgres:16-alpine`；不要在迁移中途修改 `TZ` 或字符集。

### 6.4 数据校验

```bash
mcc exec -T postgres psql -U mcc -d mcc -c "select relname, n_live_tup from pg_stat_user_tables order by relname;"
mcc exec -T postgres psql -U mcc -d mcc -c "select max(created_at) from \"Order\";"
mcc exec -T postgres psql -U mcc -d mcc -c "select count(*) from \"User\";"
```

| 检查 | 标准 |
| --- | --- |
| 表行数 | 与香港侧一致 |
| 最新记录时间 | 等于冻结时刻 |
| 试点账号登录 | 能登录、能查历史单据 |
| 业务流 | 新建一单，状态流转正常 |

### 6.5 切 DNS 与关闭香港

```bash
# TTL 提前 24 小时调到 60 秒
# @ 与 * → <CN_IP>，10 分钟后 nslookup 验证
mcc stop
# 保留一周确认无回滚需求，再释放服务器
```

### 6.6 回程后 30 天内

1. 首页底部悬挂 ICP 备案号并链接 `beian.miit.gov.cn`；
2. 提交**公安联网备案**（`beian.gov.cn`）；
3. `hepaios.cn` 301 保持；
4. 小程序、支付回调、短信签名等外部配置，此时才可动；
5. 此后境内发版按 `3-技术方案.md` §9.5「发版方式」执行：有仓库走 `deploy.sh`，无仓库继续本地构建分发，两者只差「分发」一步。

---

## 阶段 7 · 回滚预案

| 场景 | 动作 |
| --- | --- |
| 服务器初始化失败 | 删 `/opt/mcc` 重来，不涉及数据 |
| Deploy Key 不通 | 检查公钥是否贴到**正确仓库**、`ssh -T` 返回、`~/.ssh/config` 的 IdentityFile |
| ACR 拉取超时 | 改带宽为按流量 100M 重试，或走 2.2 本地构建 |
| 镜像加载后启动报错 | `mcc logs server` 看 `DATABASE_URL` / `JWT_SECRET` |
| 证书签发失败 | 先用 `http://IP` 恢复访问；检查 RAM 权限与 `Ali_Key` |
| 回程导入失败 | 用 6.3 第一步 `backup.sh` 产物恢复境内库 |
| 切 DNS 后异常 | A 记录改回原 IP，TTL 60 秒，10 分钟回退 |
| 备案被驳回 | 按原因改材料重报；期间 `hepaios.cn` 继续服务 |

---

## 阶段 8 · 验收清单

**去程（香港内测就绪）**

- [ ] 安全组只有 22 / 80 / 443，无 3389
- [ ] Deploy Key 可用，`/opt/mcc` 在 `v0.4.0`
- [ ] `mcc ps` 容器全部 running
- [ ] 数据库迁移完成，可注册、可走完整业务流
- [ ] `https://hepaios.cn` 可访问，证书有效
- [ ] `https://meihao.hepaios.cn/login` 可访问
- [ ] 未知子域显示中性提示页
- [ ] 子域登录用非本租户手机号，统一返回「手机号或密码错误」
- [ ] 邀请链接在主域与子域下都能生成并打开
- [ ] 上传品牌图片，重启容器后仍可访问（`uploads` 卷生效）
- [ ] `hepaios.com` 无任何解析记录
- [ ] cron 备份已配置并抽查可解压

**回程（境内正式）**

- [ ] `hepaios.com` 备案状态「正常」
- [ ] 数据行数与冻结时刻一致
- [ ] 备案号悬挂且可跳转
- [ ] 公安联网备案已提交
- [ ] `hepaios.cn` 301 生效
- [ ] 两地 git tag 一致

---

## 阶段 9 · 合规边界

| # | 约束 | 说明 |
| --- | --- | --- |
| 1 | **不收费、不做在线交易** | 有担保交易、收取服务费即属**经营性**互联网信息服务，需要 ICP **许可证**（不是备案），且要求境内服务器 |
| 2 | **不上小程序 / 公众号** | 微信要求 request 合法域名必须已 ICP 备案 |
| 3 | **不公开推广** | 境内可访问但无 ICP、无公安备案，公开投放会被抽查；只发邀请链接 |
| 4 | **控制数据出境规模** | 真实客户手机号、订单存香港构成个人信息出境；规模化前需评估（标准合同 / 安全评估） |
| 5 | **页面不出现备案号** | 香港站展示备案号属虚假标注 |
| 6 | **`.cn` 不指境内** | 一旦指向境内 ECS 就必须备案，否则被阻断 |

---

## 阶段 10 · 收口与遗留事项

### 10.1 `wanmuke.com` 的处置

| 项 | 结论 |
| --- | --- |
| 解析 | 保持不解析；如需保留可在切换后 301 到 `hepaios.com` |
| 网站备案 | `hepaios.com` 通过后可注销这条网站备案；不注销不影响主体 |
| 主体备案 | **保留**，它是 `hepaios.com` 备案与后续新增网站的基础 |
| 续费 | 到期前决定：留作 301 / 防御，或放弃 |

### 10.2 品牌文案切换（与域名分开的另一件事）

域名切换是零代码改动；**品牌从「万木客」改为「合拍」是文案改动，涉及代码与文档**，两者不要混在一次变更里。

代码侧（前端可见文案，共 11 个文件）：

| 文件 | 内容 |
| --- | --- |
| `apps/web/app/layout.tsx` | 站点 `title` / `description` |
| `apps/web/app/page.tsx` | 平台首页 metadata 标题 |
| `apps/web/app/solutions/wood-packaging/page.tsx` | 行业方案页 metadata 标题 |
| `apps/web/app/m/layout.tsx` | 移动端标题 |
| `apps/web/app/ops/login/page.tsx` | 运营后台登录副标题 |
| `apps/web/components/landing/landing-header.tsx` | 导航品牌名 |
| `apps/web/components/landing/site-footer.tsx` | 页脚版权 |
| `apps/web/components/auth/auth-shell.tsx` | 认证页品牌与页脚（4 处） |
| `apps/web/components/admin/admin-shell.tsx` | 侧栏品牌与 alt |
| `apps/web/app/admin/packaging-design/[id]/report/page.tsx` | 图纸标题栏英文名 |
| `apps/web/app/ops/(dashboard)/tenants/[id]/branding/page.tsx` | 品牌配置页「技术支持」说明 |

其他位置：`apps/server/src/common/swagger.ts` 的 API 描述、两个 DTO 的 `example`、`apps/web/e2e/sidebar-peek.spec.ts` 的品牌断言。

文档侧：`product/落地页.md` 品牌说明、`design/落地页.md` 文案清单、`README.md`、`deploy/env.prod.example` 注释，并各自追加 changelog（按 `0-文档驱动开发机制.md` 执行）。

> 顺序：先改文档与代码文案 → `pnpm docs:check`、typecheck、lint、e2e 全绿 → 再打 tag → 香港拉新镜像。

### 10.3 首页改版（独立需求）

当前首页 `/` 结构偏简（R-落地页-005 当初刻意做减法）。若按“借行业页骨架、装平台内容”重做，需走需求流程：改 `product/落地页.md` R-005 页面结构 → `design/落地页.md` 文案清单 → 代码 → 门禁，不与迁移混做。

### 10.4 遗留技术项

| 项 | 现状 | 处理 |
| --- | --- | --- |
| 刷新令牌 Cookie | `secure: false` | 正式 HTTPS 全量上线后改 `true`，单独安排 |
| GitHub Actions 发布 | `SSH_HOST` 指向境内 | 香港阶段手动执行；**不要改现有 secret**，避免误部 |
| 2 Mbps 带宽 | 首次拉取慢 | 建议临时改「按使用流量 100 Mbps」 |
| `.cn` 未来用途 | 临时入口与防御 | 若要让 `.cn` 指境内，必须先单独备案 |
| 服务器 2G 内存 | 运行接近上限 | 已加 2G swap；若频繁 OOM 再考虑升 4G |

---

## 附录 A · 环境变量对照

| 变量 | 首次启动（仅 IP） | 内测（Caddy + .cn） | 正式（境内 + .com） |
| --- | --- | --- | --- |
| `TENANT_BASE_DOMAIN` | 空 | `hepaios.cn` | `hepaios.com` |
| `TENANT_PUBLIC_BASE_URL` | 空 | `https://hepaios.cn` | `https://hepaios.com` |
| `WEB_PORT` | `80` | `8080` | `8080` |
| `IMAGE_TAG` | `v0.4.0` | 同左 | 同左 |

> 切换只改前两行 + DNS + 证书；代码零改动，数据库零改动（租户只存子域前缀）。

## 附录 B · 命令速查

| 目的 | 命令 |
| --- | --- |
| 登录服务器 | `ssh -i C:\Users\LGS\.ssh\mcc-hk.pem root@<HK_IP>` |
| 查看容器 | `mcc ps` |
| 看日志 | `mcc logs -f --tail=100 server` |
| 手动迁移 | `mcc run --rm --no-deps server pnpm --filter @mcc/db exec prisma migrate deploy` |
| 备份 | `cd /opt/mcc && ./deploy/backup.sh` |
| 发版 | `cd /opt/mcc && ./deploy/deploy.sh <tag>` |
| 磁盘/内存 | `df -h` / `free -h` |
| 清旧镜像 | `docker image prune -af` |

## 附录 C · 时间线

| 顺序 | 事项 | 预估 |
| --- | --- | --- |
| 1 | `hepaios.cn` 实名、注册 `hepaios.com` | 1–3 天 |
| 2 | 阶段 1–2：初始化、镜像、启动 | 1–2 小时（受带宽影响） |
| 3 | 品牌文案改版 + 门禁 | 半天 |
| 4 | 阶段 3：解析 + 证书 + Caddy | 1 小时 |
| 5 | 等 `wanmuke` 备案结果 | 约 11 个工作日 |
| 6 | 提交 `hepaios.com` 新增备案 | 当天 |
| 7 | 管局审核 | 1–20 个工作日 |
| 8 | 回程 + 切 `hepaios.com` | 半天 |
| 9 | 公安联网备案 | 开通后 30 日内 |
