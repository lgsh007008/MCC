# 供应商领域实现设计（supplier）

> 定位：供应商领域的**实现设计**（How）。需求见 `product/supplier.md`（R-供应商-001）。
> 全局约定见技术方案 §4（模块边界）/ §5（数据模型）/ §6（API 契约），本文件只写本领域落点，不重述约定。
> 模块标识：`supplier`（供应商，业务变体名，不带租户代号；ADR-017）
> 适用范围：租户（TN-00001）；扩展注册表可用性 = `{ scope: 'tenant', tenantCode: 'TN-00001' }`（design/租户.md §6.5）
> 启用方式：租户扩展登记（product/租户.md R-租户-004）；接口 = module + scope 双闸门，无 feature 门

---

## 1. 模块结构与职责

`modules/supplier` 为业务模块，遵循技术方案 §4.1 四件套模板：

```
modules/supplier/
├── supplier.controller.ts   # 列表 / 详情 / 新建 / 更新 / 状态切换 / 重名检查 / 删除
├── supplier.service.ts      # 校验、编号生成、重名检查、状态流转、期初应付
├── dto/                     # 契约形状（@nestjs/swagger class，供 OpenAPI 生成）；运行时校验用 @mcc/shared 的 zod schema
├── supplier.module.ts
└── index.ts                 # 唯一公开出口（供 purchase 校验供应商、finance 取名称快照与期初应付）
```

- `suppliers` 表归本模块（数据所有权，技术方案 §4.2）。
- 累计采购、累计付款、应付都**不落在本模块**：由 finance 实时聚合，本领域只在页面消费，不读采购表、不建冗余列；唯一例外是期初应付（上线前余额的录入源）。

## 2. 数据模型概览

> 细节归 `packages/db/prisma/schema.prisma`（表结构唯一事实源，技术方案 §5），此处只列概览与约定。

| 表 | 字段要点 | 备注 |
| --- | --- | --- |
| `suppliers` | 编号（唯一）、名称（≤100）、联系方式（≤200）、期初应付、状态、备注（≤500）、负责人（`owner_id` + `owner_name`） | 通用字段（主键、`tenant_id`、`created_at/updated_at`、`deleted_at`）按技术方案 §5.1；编号唯一按租户复合 `(tenant_id, code)`；长度限制由 `@mcc/shared` 的 `supplierInputSchema` 统一校验 |

- 名称不建唯一索引，重名只提示不阻断；重名为服务层查询
- 状态存可读字符串枚举 `active` / `inactive`
- 期初应付 `opening_payable` 为 `decimal(14,2)`，非空、默认 `0.00`、校验 ≥ 0；只作 finance 计算应付的基数，不计入累计采购与经营收支
- 删除为软删除；编号不回收，历史采购单靠名称快照保留
- **负责人**：`owner_id` 关联租户内启用账号，`owner_name` 保存选择时的姓名快照；新建未传时默认当前登录人，编辑可改派

### 2.1 数据范围资源（ADR-021）

| resource | label | scopeMode | ownerField | parentResource |
| --- | --- | --- | --- | --- |
| `supplier:supplier` | 供应商 | OWNED | `ownerId` | — |

- 列表与重名检查按 `supplier:view` 的解析范围过滤（`owner_id IN 范围`）；详情范围外返回 404；更新、启停用、删除范围外返回 403。
- 新建负责人取入参 `ownerId`，未传取当前登录人；编辑未传保留原负责人，传入则校验账号存在且启用后改派。
- 存量供应商由迁移按租户回填负责人（管理员优先，无管理员时取最早创建的启用账号）。

## 3. 编号生成

- 供应商编号 `SP-#####`：保存时事务内按**数值**取 `SP-` 前缀的最大流水 +1 生成：
  `SELECT MAX(CAST(SUBSTRING("code" FROM 4) AS INTEGER)) FROM "suppliers" WHERE "code" ~ '^SP-[0-9]+$' AND "tenant_id" = <当前租户>`（`tenant_id` 为 TEXT，不做 uuid 转换）
- 不得按 `code` 字符串倒序取最大：字典序下 `SP-99999` 大于 `SP-100000`，跨 5 位边界会生成重复编号；唯一约束兜底并发，冲突重试
- 租户内递增，超出 5 位自然进位；只读、永不复用，停用不回收

## 4. 状态流转

| 动作 | 允许条件 | 结果 |
| --- | --- | --- |
| 停用 | 当前启用 | 状态置 `inactive`；历史采购单不受影响，新建采购单不再可选 |
| 启用 | 当前停用 | 状态置 `active` |

- 状态切换记审计；停用不做在途单据校验

## 4.1 审计

- **全量写操作审计**：新建、更新、启用 / 停用、批量启用 / 停用、删除、批量删除全部经全局 `AuditInterceptor` 写 `event_logs`，`domain = supplier`、`objectType = supplier`；批量动作各记一条，payload 含 `ids` 条数与目标状态，不展开逐条。

## 5. 接口清单

| 接口 | 路径 | 用途 |
| --- | --- | --- |
| list | `GET /api/v1/suppliers` | 列表（筛选：名称模糊、状态；排序：`sortBy` = `createdAt`、`sortOrder` = `asc` / `desc`，默认倒序；分页） |
| detail | `GET /api/v1/suppliers/:id` | 详情 |
| create | `POST /api/v1/suppliers` | 新建（编号自动生成；重名仅回提示；支持 `Idempotency-Key`，同键返回首请求结果） |
| update | `PUT /api/v1/suppliers/:id` | 更新（名称、联系方式、期初应付、备注） |
| set-status | `PATCH /api/v1/suppliers/:id/status` | 启用 / 停用 |
| batch-status | `POST /api/v1/suppliers/batch-status` | 批量启用 / 停用，返回实际变更条数 |
| remove | `DELETE /api/v1/suppliers/:id` | 软删除 |
| batch-delete | `POST /api/v1/suppliers/batch-delete` | 批量软删除 |
| name-check | `GET /api/v1/suppliers/name-check?name=&excludeId=` | 重名检查 |

**公开接口**：

- `assertSelectable(id, user?)`：校验供应商存在且启用；purchase 新建或更换供应商时调用。传入 `user` 时同时校验 `supplier:view` 数据范围，范围外按「供应商不存在」返回 400
- `findById(id)`：取供应商基本信息（含已软删记录与 `deleted` 标志），供 finance 取名称快照
- `findOpeningPayables(ids)`：批量取期初应付，返回 `id → 金额字符串` 映射，供 finance 批量计算应付；含已软删记录

## 6. 前端实现节（web）

- 列表页（`/admin/suppliers`）：筛选 / 排序 / 分页按列表页模式，创建日期表头可点击切换正 / 倒序（默认倒序、切换后回第 1 页）；首列多选与批量启用 / 停用 / 删除；列表只调 `GET /api/v1/finance/payables?supplierIds=`（每批 ≤200）取 `outstanding` 一列；接口失败显示 `0.00`，不阻断加载；列表列增加「负责人」，展示 `ownerName`
- **负责人选择**：表单复用一个负责人员下拉，选项取 `GET /api/v1/users/options`；新建默认当前登录人，编辑沿用已保存负责人
- **数据范围交互**：列表、详情、重名检查与写操作由服务端按 `supplier:view` / `supplier:manage` 范围收窄；范围外详情返回 404、写操作返回 403，页面按通用错误提示处理
- **派生列权限**：`useCan('finance:view')` 为假时应付列显示「—」（接口失败或无权限 403 同样保持「—」）；`useCan('purchase:view')` 为假时删除 / 批量删除确认中的采购单数改为「采购单数不可见（无采购查看权限）」，不把缺失数据当 0 输出
- 表单页：新建与编辑共用；编号新建只读占位「系统生成」、编辑只读真实编号；名称失焦调 `name-check`；字段增加「负责人」下拉（默认当前登录人）；PC 用 `PageFrame`
- 详情页：与客户详情同构——横排信息条（编号、名称、状态、负责人、创建日期、期初应付非 0、累计采购、累计付款、应付）+ 联系信息 / 备注长文本卡；只读 + 编辑，操作区只放编辑 / 返回列表；应付三项单 id 调 finance 批量接口
- 移动页（`/m/purchase/suppliers`、`/new`、`/[id]`、`/[id]/edit`）：列表用移动列表骨架（搜索按名称）、卡片显示名称 + 应付 + 状态；详情固定标题「供应商详情」，`MobileInfoRow` 展示应付三项与联系信息，状态标签在名称右侧，`supplier:manage` 提供停用（二次确认）/ 启用（直接）/ 删除（描边 + `Trash2Icon` + 失败提示，确认前调 `supplier-summary` 取采购单数）；加载 / 失败用 `MobileListState`；底部 `MobileActionBar` 只放编辑 / 返回列表；表单用 `MobileActionBar`，控件高 48px；移动端不展示编号、不做批量；权限 `supplier:view` / `supplier:manage`
- 菜单与路由：菜单「采购 / 供应商」登记入 `product/平台布局.md` 菜单表；`apps/web/lib/nav.ts` 增采购分组；`scopeForPath` 对 `/admin/suppliers` 返回 `supplier:view`

## 7. 与其他领域的边界

- **purchase**：采购单保存时经 `assertSelectable` 校验供应商存在且启用，不读 suppliers 表；采购单保留名称快照
- **finance**：应付（累计采购 / 累计付款 / 应付）归 finance，经 `GET /api/v1/finance/payables` 批量引用；finance 取供应商名称快照经 `findById`、取期初应付经 `findOpeningPayables`，不直读 suppliers 表；supplier 不预留金额列，唯一例外是期初应付

---

## Changelog

> 变更纪律见 `0-文档驱动开发机制.md`。

### v20261114

| 位置 | 类型 | 原本 | 现在 | 原因 |
| --- | --- | --- | --- | --- |
| 全文 | 新增 | — | 建立供应商领域实现设计：四件套、suppliers 表、SP 编号、状态流转、接口清单（含公开接口）、前端实现节、边界 | 与 `product/supplier.md` 配对，支撑 R-供应商-001 落地 |
| 6 前端实现节 | 修改 | 详情两列信息卡；移动详情自写行组件；删除混在底部操作 | 详情横排信息条 + 长文本卡；移动详情用 `MobileInfoRow`、底部 `MobileActionBar` 只放编辑 / 返回，删除放内容区 | 复用客户页的详情骨架与移动共用件 |
| 6 前端实现节 · 移动详情 | 修改 | 标题用供应商名称；状态纯文字；无启停用；删除实心按钮；加载 / 失败普通文本；负数应付按原值 | 固定标题 + 状态标签；停用 / 启用入口；描边删除 + 图标 + 失败提示；`MobileListState`；负数应付显示「（预付）」 | 与客户移动详情同构，补齐入口与金额语义 |
| 5 接口清单 / 6 前端实现节 · 列表排序 | 修改 | list 固定按 `createdAt` 倒序，表头不可点 | list 增加 `sortBy`（`createdAt`）+ `sortOrder`（`asc` / `desc`）；列表「创建日期」表头可切换正 / 倒序（默认倒序、切换后回第 1 页），`orderBy` 以 `code` 作次级排序保证翻页稳定 | 与销售单 / 采购单列表的排序契约一致 |

### v20261127

| 位置 | 类型 | 原本 | 现在 | 原因 |
| --- | --- | --- | --- | --- |
| 头部声明 | 新增 | 头部无模块标识、适用范围与启用方式声明 | 头部增补三项声明：模块标识 `supplier`、适用范围（TN-00001）、启用方式（租户扩展登记，module + scope 双闸门，无 feature 门） | ADR-017 采纳：扩展成为业务模块唯一启用源 |

### v20261201

| 位置 | 类型 | 原本 | 现在 | 原因 |
| --- | --- | --- | --- | --- |
| 3 编号生成 | 修改 | 事务内取 `SP-` 前缀的最大流水 +1（按 `code` 排序） | 改为 raw SQL 按 `code` 数值后缀取最大 +1（`MAX(CAST(SUBSTRING("code" FROM 4) AS INTEGER))`，限定 `^SP-[0-9]+$`）；明确禁止字符串倒序取最大 | 字符串字典序下 `SP-99999 > SP-100000`，跨 5 位边界会生成重复编号 |
| 6 前端实现节 · 表单页 | 修改 | 联系方式未标注控件形态 | 联系方式用多行文本 `Textarea`，支持分行填写多个联系方式 | 与需求口径「多行文本」对齐 |
| 6 前端实现节 · 列表 | 新增 | 应付列与删除确认中的采购单数始终展示 | 无 `finance:view` 时应付显示「—」；无 `purchase:view` 时采购单数提示不可见；接口失败或无权限保持「—」 | 派生值来自财务 / 采购接口，无权限角色不应看到，也不能用 0 误导 |
| 2 数据模型 / 4.1 审计 / 5 接口清单 | 修改 | 表概览未记字段长度；审计只写状态切换；新建接口未写幂等键 | 表概览补名称 ≤100 / 联系方式 ≤200 / 备注 ≤500；新增「4.1 审计」覆盖全部写操作（含批量）；create 标注 `Idempotency-Key` | 代码已有、设计文档未记，补齐文档债 |

### v20261203

| 位置 | 类型 | 原本 | 现在 | 原因 |
| --- | --- | --- | --- | --- |
| 2.1 数据范围资源 | 新增 | — | 登记 `supplier:supplier`（`SHARED`，P2 升级 `OWNED` / `ownerId`） | ADR-021 / R-账号与权限-008：业务模块必须登记数据范围资源 |
| 2 数据模型 / 2.1 / 5 接口 / 6 前端 | 修改 | 供应商为共享数据，无归属人；数据范围只允许 `ALL` | 升级 `OWNED`（`ownerId`），新增 `owner_id` / `owner_name`；新建默认当前登录人；列表 / 重名检查按查看范围过滤，详情越权 404，写越权 403；`assertSelectable` 增加可选 `user` 校验；PC / 移动表单增加负责人选择，列表与详情展示负责人 | 供应商主数据需要按负责人收窄，与客户域镜像 |
