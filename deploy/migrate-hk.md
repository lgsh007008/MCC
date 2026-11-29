# 香港影子环境迁移手册（方案 A）

> 适用：把 MCC 部署到香港服务器做内测/演示，**不动已备案域名**；后续整库迁回境内。
> 读者：执行者（AI 或人）。每一步都有【命令】和【判据】，判据不满足就停下，不要往下走。
> 当前状态：香港服务器尚未开通，从阶段 0 开始。

---

## 0. 原则（先读这四条）

1. **wanmuke.com 及其任何子域都不解析到香港**。备案与"域名解析地"绑定，解析到境外会被判定接入信息不符，可能注销备案。
2. **香港环境用独立域名**（如 `mcc-hk.com`），与主域完全无关。
3. **同一时刻只有一个主库**。香港期间真实业务只写香港，境内停写或仅供查询；回程时整库覆盖，不做双库合并。
4. **两边必须跑同一个 git tag**。schema 版本不一致会导致回程 restore 后 `prisma migrate deploy` 报错。

---

## 1. 变量清单（执行前填好）

| 变量 | 说明 | 示例 |
| --- | --- | --- |
| `REPO_URL` | 仓库地址 | `git@github.com:xxx/mcc.git` |
| `TAG` | 部署用的 git tag | `v0.3.0` |
| `HK_IP` | 香港服务器公网 IP | `43.x.x.x` |
| `HK_DOMAIN` | 香港独立域名 | `mcc-hk.com` |
| `CN_IP` | 境内服务器公网 IP | `47.x.x.x` |
| `PG_PASSWORD` | 数据库密码（`openssl rand -hex 24` 生成） | — |
| `JWT_SECRET` | 令牌密钥（`openssl rand -hex 48` 生成） | — |

---

## 阶段 0 · 开通香港服务器（首次，约 20 分钟）

### 0.1 选型

| 项 | 建议 |
| --- | --- |
| 产品 | 阿里云「轻量应用服务器」香港地域（或腾讯云轻量香港） |
| 配置 | 2 核 2G / 40–60GB 系统盘，峰值带宽 30Mbps |
| 镜像 | Ubuntu 22.04 LTS |
| 账号 | 用公司账号（与企业备案主体一致，便于后续资质继承） |

> **不要选"中国内地"地域**，选中国香港。香港地域无需 ICP 备案。

### 0.2 安全组 / 防火墙

放行入方向：`22`（SSH）、`80`（HTTP）。若后续要 HTTPS，再加 `443`。

**判据**：本机 `ssh root@<HK_IP>` 能登录。

---

## 阶段 1 · 服务器初始化（约 15 分钟）

### 1.1 基础环境

```bash
timedatectl set-timezone Asia/Shanghai
apt-get update && apt-get install -y git curl
curl -fsSL https://get.docker.com | sh
systemctl enable --now docker
docker compose version
```

**判据**：`docker compose version` 输出 v2.x；`date` 显示 CST 时间。

### 1.2 拉取代码

```bash
mkdir -p /opt/mcc && cd /opt/mcc
git clone <REPO_URL> .
git checkout <TAG>
chmod +x deploy/*.sh
```

**判据**：`git describe --tags` 显示与 `TAG` 一致。

### 1.3 配置环境变量

```bash
cd /opt/mcc
cp deploy/env.prod.example .env.prod
chmod 600 .env.prod
openssl rand -hex 24   # 填入 POSTGRES_PASSWORD
openssl rand -hex 48   # 填入 JWT_SECRET
```

`.env.prod` 必填项：

```
ACR_REGISTRY=（保留模板原值即可，本机构建不拉取）
ACR_NAMESPACE=meihaomcc
IMAGE_TAG=<TAG>
POSTGRES_USER=mcc
POSTGRES_PASSWORD=<openssl 生成值>
POSTGRES_DB=mcc
JWT_SECRET=<openssl 生成值>
LOG_LEVEL=info
WEB_PORT=80
```

**判据**：`grep -c 'replace-with' .env.prod` 输出 `0`。

### 1.4 建一个 compose 快捷命令

```bash
cat > /usr/local/bin/mcc <<'EOF'
#!/usr/bin/env bash
cd /opt/mcc
exec docker compose --env-file .env.prod -f docker-compose.prod.yml "$@"
EOF
chmod +x /usr/local/bin/mcc
```

**判据**：`mcc version` 有输出，`mcc config | head` 能解析出配置。

---

## 阶段 2 · 构建与启动（约 20 分钟）

> 香港到北京 ACR 拉镜像会很慢，改为**本机构建**。构建需要访问 npm registry，香港网络正常。

### 2.1 构建

```bash
cd /opt/mcc
mcc build
```

**判据**：`mcc images` 中出现 server 与 web 两个镜像。

### 2.2 起数据库与缓存

```bash
mcc up -d postgres redis
sleep 10
docker inspect -f '{{.State.Health.Status}}' "$(mcc ps -q postgres)"
```

**判据**：输出 `healthy`。

### 2.3 执行数据库迁移

```bash
mcc run --rm --no-deps server pnpm --filter @mcc/db exec prisma migrate deploy
```

**判据**：输出 `All migrations have been successfully applied.`

### 2.4 灌种子数据（空库阶段用，有真实数据时跳过）

```bash
mcc run --rm --no-deps server pnpm --filter @mcc/server run seed
```

**判据**：无报错退出；`mcc exec postgres psql -U mcc -d mcc -c '\dt'` 能看到业务表。

### 2.5 启动全部服务

```bash
mcc up -d
mcc ps
curl -I http://127.0.0.1
```

**判据**：`mcc ps` 四个容器均为 `running`；`curl` 返回 `HTTP/1.1 200`。

---

## 阶段 3 · 域名与访问（约 15 分钟 + DNS 生效）

### 3.1 购买独立域名

在阿里云/腾讯云购买 `mcc-hk.com`（或同类），完成实名认证。

**禁止使用**：`wanmuke.com` 及其任何子域。

### 3.2 解析

| 记录类型 | 主机记录 | 记录值 |
| --- | --- | --- |
| A | `@` | `<HK_IP>` |
| A | `www` | `<HK_IP>` |

**判据**：本机 `nslookup <HK_DOMAIN>` 返回香港 IP；浏览器打开 `http://<HK_DOMAIN>` 能看到首页。

> 内测期走 HTTP 可接受。若要 HTTPS，后续加一层 Caddy 反代即可，不在本次范围。

---

## 阶段 4 · 运行期运维

### 4.1 每日备份

```bash
crontab -e
# 加入：
0 3 * * * cd /opt/mcc && ./deploy/backup.sh >> /opt/mcc/deploy/backup.log 2>&1
```

**判据**：次日检查 `ls -lh /opt/mcc/backups/` 有新文件。

### 4.2 发布新版本（不走 ACR，手动）

```bash
cd /opt/mcc
git fetch origin --tags --force
git checkout --force <新TAG>
mcc build
mcc run --rm --no-deps server pnpm --filter @mcc/db exec prisma migrate deploy
mcc up -d
```

**判据**：`mcc ps` 正常，页面版本号/功能已更新。

### 4.3 日常排查

```bash
mcc ps                 # 容器状态
mcc logs -f --tail=100 server
mcc logs -f --tail=100 web
df -h                  # 磁盘（40G 盘需留意镜像累积）
docker image prune -af # 清理旧镜像
```

---

## 阶段 5 · 回程：香港 → 境内（有真实数据后执行）

**前置**：确认境内没有新写入；提前通知试点客户停机窗口。

### 5.1 香港侧冻结并导出

```bash
cd /opt/mcc
mcc stop web server
STAMP=$(date +%Y%m%d-%H%M%S)
mcc exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB"' | gzip > /opt/mcc/backups/hk-final-${STAMP}.sql.gz
ls -lh /opt/mcc/backups/hk-final-${STAMP}.sql.gz
```

**判据**：文件存在且大小 > 0（空库也有几十 KB）。

### 5.2 传输到境内

```bash
scp /opt/mcc/backups/hk-final-*.sql.gz root@<CN_IP>:/opt/mcc/
```

**判据**：境内机器 `ls -lh /opt/mcc/hk-final-*.sql.gz` 看到文件，大小一致。

### 5.3 境内先备份，再覆盖

```bash
cd /opt/mcc
./deploy/backup.sh                       # 保住境内现有数据
mcc stop web server
mcc exec -T postgres psql -U mcc -d postgres -c 'DROP DATABASE mcc;' -c 'CREATE DATABASE mcc;'
gunzip -c hk-final-*.sql.gz | mcc exec -T postgres psql -U mcc -d mcc
mcc run --rm --no-deps server pnpm --filter @mcc/db exec prisma migrate deploy
mcc up -d
```

**判据**：`mcc ps` 四容器运行；迁移命令输出成功。

### 5.4 数据校验（四项全过才算迁移成功）

```bash
# 1) 关键表行数（与香港侧导出的数字对比，应一致）
mcc exec -T postgres psql -U mcc -d mcc -c "select relname, n_live_tup from pg_stat_user_tables order by relname;"

# 2) 最新记录时间
mcc exec -T postgres psql -U mcc -d mcc -c "select max(created_at) from \"Order\";"

# 3) 用户表数量
mcc exec -T postgres psql -U mcc -d mcc -c "select count(*) from \"User\";"
```

| 检查 | 标准 |
| --- | --- |
| 表行数 | 与香港侧一致 |
| 最新记录时间 | 等于冻结时刻 |
| 试点账号登录 | 能登录、能查到历史订单 |
| 业务流 | 新建一单，状态流转正常 |

### 5.5 切回域名

1. 提前 24 小时把 `wanmuke.com` 的 TTL 调到 60 秒
2. A 记录改回 `<CN_IP>`
3. 等待 10 分钟，`nslookup wanmuke.com` 确认指向境内

**判据**：域名访问正常，首页底部备案号可点击跳转工信部。

### 5.6 关闭香港环境（保留一周再销毁）

```bash
mcc stop
# 一周后确认无回滚需求，再释放服务器
```

### 5.7 备案状态复查

登录阿里云备案控制台，确认 `wanmuke.com` 状态仍为「正常」。
若显示异常/被注销，需按新增备案流程重新提交。

---

## 6. 回滚预案

| 场景 | 动作 |
| --- | --- |
| 香港环境起不来 | 保留境内不动，删除 `/opt/mcc` 重来；不涉及数据 |
| 回程导入失败 | 用 5.3 第一步的 `./deploy/backup.sh` 产物恢复境内库 |
| 切 DNS 后异常 | A 记录改回原 IP，TTL 60 秒，10 分钟内回退 |
| 回程后发现数据缺失 | 香港机器未销毁前，重新导出并重做 5.3 |

---

## 7. 验收清单（去程完成的标准）

- [ ] `mcc ps` 四个容器 running
- [ ] `http://<HK_DOMAIN>` 可访问，页面正常
- [ ] 数据库迁移已执行，表结构完整
- [ ] 能注册账号、能走一单完整业务流程
- [ ] `wanmuke.com` 解析未变（仍指向境内）
- [ ] cron 备份已配置并跑通一次
- [ ] 两地 git tag 一致

---

## 8. 常见故障

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| `mcc build` 卡在 npm install | 网络到 registry 慢 | 确认 `.npmrc` 镜像可用，或加 `--network=host` 重试 |
| postgres 一直 `starting` | 数据卷权限/密码含特殊字符 | 密码只用 `openssl rand -hex`，避免 `@:/` |
| 页面 502 | server 未就绪 | `mcc logs server` 看 Prisma 连接串 |
| 磁盘满导致 Redis 拒写 | 镜像累积 | `docker image prune -af`，并确认日志有 max-size |
| 域名打不开 | 安全组未放行 80 / DNS 未生效 | 先用 IP 验证服务，再查解析 |

---

## 9. 合规提示（不可跳过）

1. 香港属境外，**用户数据存香港构成数据出境**。试点阶段数据量小可接受，规模化前需评估（标准合同/安全评估）。
2. 香港环境**不要宣传为正式官网**，页面上不要出现 ICP 备案号。
3. 回程后 30 天内确认公安联网备案仍有效。
