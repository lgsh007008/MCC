# MCC

> 根目录 `mockups/` 为设计参考资产，`Z回收（归档）/` 为历史文档归档；两者不参与运行，也不属于现行开发文档体系。

## 环境要求

| 工具 | 版本 / 说明 |
| --- | --- |
| Node.js | >= 20.9（推荐 22 LTS） |
| pnpm | 12.11.2（根 `package.json` 已声明，corepack 启用后自动切换） |
| Docker Desktop | 需要（本地 PostgreSQL 16 + Redis 7 跑在容器里） |

首次使用先启用 pnpm（Windows 建议在 PowerShell 中执行；若提示权限不足，用管理员终端）：

```
corepack enable
corepack prepare pnpm@12.11.2 --activate
```

仍无法使用 pnpm 时，可改用 `npm install -g pnpm@12.11.2`。

## 首次准备（新电脑从零开始）

按顺序执行，缺一步都可能导致服务起不来。

### 1. 安装依赖

```
pnpm install
```

### 2. 启动数据库与 Redis

先打开 Docker Desktop，等状态变为 Engine running，然后在项目根目录执行：

```
docker compose up -d
docker compose ps
```

首次会拉取镜像。Postgres 首次初始化需要几秒，等容器状态稳定后再执行下一步。

### 3. 初始化环境变量

PowerShell：

```
Copy-Item apps\web\.env.example apps\web\.env.local
Copy-Item apps\server\.env.example apps\server\.env
Copy-Item apps\agent\.env.example apps\agent\.env
Copy-Item packages\db\.env.example packages\db\.env
```

复制后还需编辑 `apps\server\.env`，至少填写以下两项（示例文件中的默认值为空，不能直接使用）：

```
JWT_SECRET=dev-only-please-change-0123456789abcdef0123456789abcdef
SEED_ADMIN_PHONE=13800000001
```

- `JWT_SECRET`：任意 >= 32 位随机字符串；生产环境必须单独生成，不得复用本地值。
- `SEED_ADMIN_PHONE`：本地开发与 E2E 统一使用 `13800000001`；必须是 11 位手机号。
- `packages\db\.env` 仅供 Prisma CLI 使用，默认连接串已适配本地 `docker compose`，通常不用改。
- 其余变量保持默认即可；web 的 API 代理默认指向 `http://localhost:3001`，无需配置。

### 4. 初始化数据库（首次必做）

```
pnpm db:migrate:dev
pnpm db:generate
```

`db:migrate:dev` 会建表并写入首个租户、标准版套餐与系统 `ADMIN` 角色；`db:generate` 生成 Prisma Client。若迁移失败，先确认 5432 端口可用、Postgres 容器已就绪。

### 5. 初始化账号

```
pnpm --filter @mcc/server run seed
```

创建两个初始账号：

- 租户管理员 `admin`，登录手机号为 `SEED_ADMIN_PHONE`，初始密码 `Mcc@2026`
- 平台运营账号 `opsadmin`，初始密码 `Mcc@2026`

seed 幂等，可重复执行；修改 `SEED_ADMIN_PHONE` 后重跑会补齐缺失手机号。

### 6. 启动开发服务

```
pnpm dev
```

### 7. 访问与登录

| 入口 | 地址 |
| --- | --- |
| 落地页 | http://localhost:3000/ |
| 租户登录 | http://localhost:3000/login |
| 管理后台 | http://localhost:3000/admin |
| 平台运营登录 | http://localhost:3000/ops/login |
| 后端 API | http://localhost:3001/api/v1 |
| API 文档 | http://localhost:3001/api/docs |

| 身份 | 账号 | 初始密码 |
| --- | --- | --- |
| 租户管理员 | 手机号 `13800000001`（或你填入的 `SEED_ADMIN_PHONE`） | `Mcc@2026` |
| 平台运营 | `opsadmin` | `Mcc@2026` |

首次登录后建议尽快修改初始密码。

## 租户子域本地调试

本地用 `lvh.me`（公共泛解析，任意子域指向 `127.0.0.1`），不需要买域名或改 hosts。

1. 在 `apps/server/.env` 增加：

```ini
TENANT_BASE_DOMAIN=lvh.me
TENANT_PUBLIC_BASE_URL=http://lvh.me:3000
```

2. 重启开发服务：`pnpm dev`。
3. 访问 `http://meihao.lvh.me:3000/login`（TN-00001 已回填前缀 `meihao`）。
4. 运营配置：`http://localhost:3000/ops/tenants` → 租户详情 →「品牌与域名」。
5. 生产上线见 `3-技术方案.md` §9.5「租户子域上线清单」。

## 日常启动（以后每次开发）

1. 打开 Docker Desktop，等状态变为 Engine running（设置里可勾选开机自启，省掉这步）。
2. 启动数据库（容器常驻，镜像已下载过会很快）：

```
cd d:\0000MCC
docker compose up -d
```

3. 如果刚拉取了包含新迁移的代码，先执行：

```
pnpm db:migrate:dev
```

4. 启动开发服务：

```
pnpm dev
```

浏览器访问 http://localhost:3000/login（管理后台 http://localhost:3000/admin）。

> `pnpm install`、复制 `.env`、首次迁移与 seed 只在初次 / 新机器上需要，日常启动不用。停止开发服务按 `Ctrl+C`；停数据库用 `docker compose down`（一般不用停）。

## 常用命令

| 命令 | 作用 |
| --- | --- |
| pnpm dev | 启动 web / server / agent 开发服务 |
| pnpm build | 构建全部应用 |
| pnpm lint | 代码检查 |
| pnpm typecheck | 类型检查 |
| pnpm test | 运行测试（需数据库已迁移） |
| pnpm format | 代码格式化 |
| pnpm docs:check | 文档体系校验 |
| pnpm db:generate | 生成 Prisma Client |
| pnpm db:migrate:dev | 应用迁移并生成 Client（开发环境） |
| pnpm db:migrate:deploy | 仅应用已有迁移（生产 / CI 口径） |
| pnpm db:studio | 打开 Prisma Studio |
| pnpm --filter @mcc/server run seed | 初始化租户管理员与平台运营账号（幂等） |

## 测试（分层与落点见技术方案 §10）

本地跑测试前，先确保：

1. `docker compose up -d` 已启动 PostgreSQL 与 Redis；
2. 数据库已执行迁移（`pnpm db:migrate:dev`）；
3. E2E 额外需要安装浏览器并执行 seed。

| 命令 | 层次 | 说明 |
| --- | --- | --- |
| `pnpm lint` | 静态门禁 | 全仓 eslint，含模块边界规则（§4.2：跨模块只许走 index） |
| `pnpm test` | 单测/契约集成 | server（auth / 订单关键路径，需 PG/Redis 且已迁移）、shared 计算纯函数、web 纯函数 |
| `pnpm --filter @mcc/web run test:e2e` | E2E 冒烟 | Playwright 登录→首页→订单菜单→销售单列表→登出→守卫全链路；web 与 server 由 playwright 配置本机代起（已在跑则复用） |

E2E 首次运行：

```
pnpm --filter @mcc/web exec playwright install chromium
pnpm --filter @mcc/server run seed
pnpm --filter @mcc/web run test:e2e
```

E2E 用例使用固定测试号 `13800000001` / `Mcc@2026`，`SEED_ADMIN_PHONE` 应保持一致。

## 常见问题

1. **登录报“缺少 JWT_SECRET”**：`apps\server\.env` 未填写 `JWT_SECRET`，填写后重启 server。
2. **seed 报“缺少 SEED_ADMIN_PHONE”**：填写 `apps\server\.env` 的 `SEED_ADMIN_PHONE`（11 位手机号）后重跑。
3. **启动或类型检查报 Prisma Client 不存在 / 未导出**：执行 `pnpm db:generate`。
4. **`prisma migrate` 连不上数据库**：确认 Docker Desktop 已启动、5432 未被占用，并检查 `packages\db\.env` 是否存在。
5. **`pnpm` 不是内部或外部命令**：执行 `corepack enable` 后重开终端，或 `npm install -g pnpm@12.11.2`。
6. **E2E 报浏览器未安装**：执行 `pnpm --filter @mcc/web exec playwright install chromium`。
7. **端口被占用**：3000（web）、3001（server）、5432（Postgres）、6379（Redis）；用 `Get-NetTCPConnection -LocalPort 5432` 等方式排查。
8. **Docker 拉取镜像超时**：见下方「国内网络：Docker 镜像加速」。

## 国内网络：Docker 镜像加速

国内直连 Docker Hub 常超时（报 registry-1.docker.io 拉取失败），导致首次准备第 2 步卡住。遇到时：

1. 在本机 %USERPROFILE%\.docker\daemon.json 里给 registry-mirrors 数组填入以下可用地址（可配多个）：
   - https://docker.1panel.live
   - https://dockerproxy.net
   - https://docker.1ms.run

2. 重启 Docker Desktop；

3. 重新执行 `docker compose up -d`。

## 已知坑（Windows 开发环境，改配置前先看这里）

1. **server 的 dev 运行方式**：`apps/server` 是纯 ESM 项目（NestJS 12 仅 ESM 入口），dev 脚本用 `nodemon`（exec 仍走自定义 loader `./loader.mjs`：相对导入 .js↔.ts 映射 + workspace 包 TS 源编译 + SWC 产出装饰器元数据；监视范围为 src 与 workspace 包源码）。**不要改回 tsx**——tsx/esbuild 不产装饰器元数据，NestJS 依赖注入会静默失效（注入值为 undefined）。

2. **@swc/core 版本锁定 1.7.42**：更新版（≥1.13）加载原生绑定时会做缓存目录安全检查，本机用户目录 ACL 不满足（报 ERR_SWC_NATIVE_CACHE），故锁定旧版，并由 `pnpm-workspace.yaml` 的 overrides 把 `@swc-node/core` 固定在兼容的 1.13.1。升级前先在目标机器验证 `node -e "require('@swc/core').version"`。

3. **vitest 配置必须用 .mts 扩展名**：vite 7 为纯 ESM，CJS 方式加载配置文件会报 ERR_REQUIRE_ESM（server 与 shared 均已处理）。

4. **安装新依赖后**：若有依赖带安装脚本被 pnpm 拦截（ERR_PNPM_IGNORED_BUILDS），按需在 `pnpm-workspace.yaml` 的 `allowBuilds` 里放行。

## 契约再生成（接口变更后必做）

接口定义只写在后端代码里，契约由装饰器生成（ADR-006，禁止手写接口文档）。改了任一接口后执行：

```
pnpm --filter @mcc/server run gen:openapi   # 后端装饰器 → packages/shared/openapi.json
pnpm --filter @mcc/shared run gen:client    # openapi.json → 类型化 client 类型
```

前端 web 直接消费 `@mcc/shared` 的类型化 client，接口改动时前端编译即报错。
