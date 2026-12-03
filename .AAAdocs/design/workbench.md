# 工作台领域实现设计（workbench）

> 定位：工作台领域的**实现设计**（How）。需求见 `product/workbench.md`（R-工作台-001）。
> 全局约定见技术方案 §4（模块边界）/ §6（API 契约）/ §7（前端规范）/ §8（认证与安全）；本文件只写本领域落点，不重述约定。

---

## 1. 模块结构与职责

`modules/workbench` 是一个只读页面模块，遵循技术方案 §4.1 四件套模板：

```
modules/workbench/
├── workbench.controller.ts    # GET /api/v1/workbench/context
├── workbench.service.ts       # 返回工作台卡片目录（静态元数据）
├── dto/                       # 契约形状
├── workbench.module.ts
└── index.ts                   # 唯一公开出口
```

- 本模块**不拥有业务表**、不读写 Prisma、不导入任何业务模块；它只负责确认工作台扩展已启用、`workbench:view` 已具备，并返回卡片目录。
- 业务数据由前端调用各数据所属模块的公开接口；工作台不提供聚合数据接口，因此不存在跨模块读表。
- 后续若出现复杂聚合或权限裁剪，再增加只读聚合接口，内部只调各模块 `index.ts` 的公开 Service，不新增直读表能力。

## 2. 数据模型概览

本模块不新增表。

| 数据 | 落点 | 说明 |
| --- | --- | --- |
| 工作台启用状态 | `tenant_feature_definitions` | `module_key = sawmill_workbench`，`TN-00001` 登记扩展 |
| 页面权限 | `SCOPES` / `role_permissions` | `workbench:view`；系统 `ADMIN` 自动拥有 |
| 菜单结构 | `packages/shared/src/menu-catalog.ts` | 分组「工作台」+ 菜单项「经营工作台」 |
| 卡片目录 | `packages/shared/src/workbench.cards.ts` | 静态纯数据；不落库、不可运营编辑 |
| 首页模式 | `tenants.home_mode` / `home_module_key` | `TN-00001` 为 `MODULE` / `sawmill_workbench`；由运营在租户详情「首页设置」维护，不存页面路径 |

### 2.1 数据范围资源（ADR-021）

- 本模块不拥有业务表，不登记数据范围资源。
- 工作台卡片数据由前端调用各来源模块接口，按来源模块的 scope 与数据范围裁剪；`workbench:view` 只控制页面入口，不扩大任何来源数据范围。

## 3. 接口清单

| 接口 | 路径 | 用途 |
| --- | --- | --- |
| workbench-context | `GET /api/v1/workbench/context` | 工作台上下文：确认模块启用与 `workbench:view`，返回卡片目录元数据；不返回业务数据 |

- 控制器声明 `@RequireModule('sawmill_workbench')` 与 `@RequireScopes('workbench:view')`。
- 响应只含卡片 key、标题、说明、所属模块与所需 scope，不含业务数值、租户内部字段或权限清单。
- 契约由 NestJS 装饰器生成 OpenAPI（ADR-006），不手写接口文档。

## 4. 前端实现节（web）

- **路由**：`app/admin/workbench/page.tsx`，页面归工作台域；`scopeForPath('/admin/workbench')` 返回 `workbench:view`。
- **页面模式**：按 `product/平台布局.md`「工作台页」执行；页头 + 两列卡片区，窄屏单列，页面可纵向滚动，不出现页面级横向滚动。
- **会话**：等待 `currentExtensions()` / `currentPermissions()` 恢复后再渲染；未恢复时显示加载态。
- **闸门**：先调 `GET /api/v1/workbench/context`；失败时按错误码显示「工作台未开通」或「无权限」，不继续请求业务接口。
- **卡片可见性**：用共享 `resolveWorkbenchCards(activeModuleKeys, permissions)` 过滤；模块未启用或 scope 不足的卡不渲染、不请求。
- **数据请求**（全部调用既有公开接口，不新增后端聚合）：
  - 经营概览：`GET /api/v1/finance/summary?dateFrom=&dateTo=`，查询本月 1 日至今天；
  - 生产批次：`GET /api/v1/production-batches?page=1&pageSize=5&status=open`；
  - 库存：`GET /api/v1/inventory/summary`；
  - 销售单：`GET /api/v1/sale-orders?page=1&pageSize=5`；
  - 采购单：`GET /api/v1/purchase-orders?page=1&pageSize=5`。
- **queryKey**：`['finance-summary', from, to]`、`['production-batches', 1, { status: 'open' }]`、`['inventory-summary']`、`['sale-orders', 1, { pageSize: 5 }]`、`['purchase-orders', 1, { pageSize: 5 }]`；与既有页面共用资源域，写操作后统一失效。
- **区块状态**：每个区块独立 `useQuery`，各自渲染加载 / 失败 / 空态；不使用整页阻塞式加载。
- **快捷入口**：只渲染当前账号具备对应 `manage` scope 的入口；链接指向既有新建页。
- **视觉**：卡片用平台容器令牌（边框、圆角、背景），不写死颜色；工作台不使用新的页面级样式体系。

## 5. 跨模块边界

- 工作台模块不导入 order / finance / production / purchase 的任何内部实现，也不查询它们的表。
- 前端只调用各模块公开 API；各 API 自己执行 module + scope 校验和租户隔离。
- 若将来需要服务端聚合，按技术方案 §4.4 / ADR-014 的登记流程处理；默认仍优先客户端组合。
- 工作台页面不属于 `platform`，`/admin` 内核首页不引用工作台组件；两者只在首页模式与菜单层发生关系：首页模式为 `MODULE/sawmill_workbench` 时，首页标签即工作台，菜单同路径入口的显隐由菜单设置控制（默认显示）。

## 6. 测试

- **共享纯函数**：`resolveWorkbenchCards` 按模块与 scope 过滤；工作台卡片目录 key 唯一；新增 scope 出现在权限目录。
- **服务端集成**：未启用扩展返回 `FEATURE_DISABLED`；无 `workbench:view` 返回 403；启用且具备权限时返回卡片目录；响应不含业务数据与租户内部字段。
- **Web 单测**：菜单目录包含工作台分组与菜单项；图标唯一；`scopeForPath('/admin/workbench')` 正确；`resolveHomePath('module', 'sawmill_workbench', ...)` 命中工作台。
- **E2E**：`TN-00001` 登录后直接进入 `/admin/workbench`，顶部标签为「首页」，侧边菜单同路径入口默认显示且可经菜单设置隐藏；卡片区块与数据加载正常；`/admin` 直接访问跳回工作台。扩展停用后的接口拒绝由服务端集成测试覆盖，首页回退与菜单显隐由首页模式 / 菜单设置用例覆盖。
- **文档**：`pnpm docs:check` 通过；本领域 product/design 配对完整。

---

## Changelog

### v20261202

| 位置 | 类型 | 原本 | 现在 | 原因 |
| --- | --- | --- | --- | --- |
| 全文 | 新增 | — | 新增工作台实现设计：只读页面模块、上下文接口、卡片目录、前端取数、跨模块边界与测试 | 承接 `R-工作台-001`，作为 TN-00001 路线一落地样板 |
| 2 数据模型 / 5 跨模块边界 / 6 测试 | 修改 | 工作台仅作为独立菜单，默认落地可选 | 首页模式改为 `home_mode` / `home_module_key`；`TN-00001` 为 `MODULE/sawmill_workbench`，首页标签即工作台、菜单项合并隐藏；测试改为登录直达工作台与首页回退 | R-平台布局-005：工作台作为租户首页挂载 |
| 5 跨模块边界 / 6 测试 | 修改 | 首页模式下菜单同路径入口强制合并隐藏 | 不再强制合并，入口显隐由菜单设置控制（默认显示）；E2E 断言入口可见 | 运营需要自行控制侧栏是否保留工作台入口 |

### v20261203

| 位置 | 类型 | 原本 | 现在 | 原因 |
| --- | --- | --- | --- | --- |
| 全文 | 复核 | — | 跨日提交前复核正文与实现一致 | 工作跨日，按日分节留痕 |
| 2.1 数据范围资源 | 新增 | — | 声明本模块无业务表、不登记数据范围资源；卡片数据按来源模块 scope 与数据范围裁剪 | ADR-021 / R-账号与权限-008：业务模块数据范围资源登记 |
