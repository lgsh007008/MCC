import { existsSync } from 'node:fs';
import path from 'node:path';

// 模块边界规则（技术方案 §4.2 的等价实现，替代 eslint-plugin-boundaries）：
// 该插件在 eslint 10 + pnpm 布局下依赖解析链不可靠，故按「文件路径」直接判定——
// * 相对导入的目标落在 src/modules/<domain>/ 下时，
//   - 跨模块（目标 domain ≠ 来源 domain）只许指向对方的 index（唯一公开出口）；
//   - 其余一律算直达内部实现/表，报错拦截（ADR-001 要求 CI 强制的边界纪律）。
// * tests 来源不做限制（测试需断点级访问内部）。
// 不依赖任何模块解析器：.js 后缀按 NodeNext 约定映射 .ts，无后缀补 .ts 或 /index.ts。

const MODULES_RE = /[/\\]src[/\\]modules[/\\]([^/\\]+)[/\\]/;

function resolveTsCandidate(fromFile, source) {
  let target = path.resolve(path.dirname(fromFile), source);
  if (target.endsWith('.js')) {
    target = `${target.slice(0, -3)}.ts`;
  } else if (!/\.\w+$/.test(target)) {
    if (existsSync(`${target}.ts`)) {
      target = `${target}.ts`;
    } else {
      target = path.join(target, 'index.ts');
    }
  }
  return target;
}

function moduleOf(filePath) {
  const match = MODULES_RE.exec(filePath);
  return match ? match[1] : null;
}

export const noModuleInternals = {
  meta: {
    type: 'problem',
    messages: {
      forbidden:
        '模块边界（技术方案 §4.2）：只许经公开出口（index）引用其他模块，禁止直接读对方内部实现或表',
    },
    schema: [],
  },
  create(context) {
    const fromFile = context.filename ?? context.getFilename();

    return {
      ImportDeclaration(node) {
        const source = String(node.source.value ?? '');
        if (!source.startsWith('.')) {
          return;
        }
        // 测试允许直达模块任意文件（含内部实现），以便断点级验证
        if (fromFile.replaceAll('\\', '/').includes('/test/')) {
          return;
        }
        const target = resolveTsCandidate(fromFile, source);
        const targetModule = moduleOf(target);
        if (!targetModule) {
          return; // 目标是模块外的文件（common/root 等），本规则只守模块边界
        }
        const fromModule = moduleOf(fromFile);
        // 跨模块访问（含 common 等模块外来源）：目标必须是对方的 index
        if (fromModule !== targetModule && path.basename(target) !== 'index.ts') {
          context.report({ node, messageId: 'forbidden' });
        }
      },
    };
  },
};

// 内核不得引用业务模块（ADR-017 / 技术方案 §4.2 第 5 条）：
// 平台内核只提供登录、租户、账号、审计等横切能力，业务模块由扩展注册表挂载。
// 内核一旦 import 业务模块，模块就无法单独交付、复用与抽包；这类耦合不会引发编译错误，
// 只能靠本规则在 CI 拦住。
const KERNEL_MODULES = new Set(['auth', 'tenant', 'audit']);
const BUSINESS_MODULES = new Set([
  'order',
  'customer',
  'purchase',
  'supplier',
  'production',
  'finance',
  'packaging',
  'workbench',
  'group-standard',
]);

export const noKernelToBusiness = {
  meta: {
    type: 'problem',
    messages: {
      forbidden:
        '内核边界（ADR-017 / 技术方案 §4.2）：平台内核（auth / tenant / audit）禁止 import 业务模块（order / customer / purchase / supplier / production / finance / packaging / workbench / group-standard）',
    },
    schema: [],
  },
  create(context) {
    const fromFile = context.filename ?? context.getFilename();
    if (fromFile.replaceAll('\\', '/').includes('/test/')) {
      return {};
    }
    const fromModule = moduleOf(fromFile);
    if (!fromModule || !KERNEL_MODULES.has(fromModule)) {
      return {};
    }

    return {
      ImportDeclaration(node) {
        const source = String(node.source.value ?? '');
        if (!source.startsWith('.')) {
          return;
        }
        const targetModule = moduleOf(resolveTsCandidate(fromFile, source));
        if (targetModule && BUSINESS_MODULES.has(targetModule)) {
          context.report({ node, messageId: 'forbidden' });
        }
      },
    };
  },
};

// 跨域只读白名单（ADR-014 / 技术方案 §4.4）：
// 默认禁止跨模块直读他域 Prisma 表；只有登记过的消费方 + 模型 + 只读方法放行。
// 该规则只守业务模型（order / purchase / finance / production / packaging / customer / supplier），
// 平台内核表走公开接口；未登记访问与写操作均在 CI 直接拦截。
const MODEL_OWNER = new Map([
  ['customer', 'customer'],
  ['supplier', 'supplier'],
  ['saleOrder', 'order'],
  ['saleOrderItem', 'order'],
  ['saleOrderCostLayer', 'order'],
  ['purchaseOrder', 'purchase'],
  ['financeAccount', 'finance'],
  ['financeCashEntry', 'finance'],
  ['productionBatch', 'production'],
  ['materialIssue', 'production'],
  ['productionOutput', 'production'],
  ['productionOutputLine', 'production'],
  ['inventoryAdjustment', 'production'],
  ['inventoryAdjustmentItem', 'production'],
  ['packagingProject', 'packaging'],
  ['packagingUnit', 'packaging'],
  ['packagingPart', 'packaging'],
  ['packagingTemplate', 'packaging'],
  ['packagingMaterial', 'packaging'],
]);

// ADR-014 登记表（与 3-技术方案 §4.4 保持一致）：消费方 → 可读模型。
const CROSS_DOMAIN_READS = new Map([
  ['finance', new Set(['saleOrder', 'purchaseOrder'])],
  ['production', new Set(['saleOrder', 'saleOrderItem', 'purchaseOrder'])],
]);

// ADR-014 只读手段：仅 findMany / count / aggregate / groupBy。
const READ_METHODS = new Set(['findMany', 'count', 'aggregate', 'groupBy']);

const isClientRoot = (node) => {
  if (node.type === 'Identifier') {
    return node.name === 'tx';
  }
  return (
    node.type === 'MemberExpression' &&
    !node.computed &&
    node.property.type === 'Identifier' &&
    node.property.name === 'client'
  );
};

export const noUnregisteredModelRead = {
  meta: {
    type: 'problem',
    messages: {
      unregistered:
        '跨域读表白名单（ADR-014 / 技术方案 §4.4）：{{module}} 模块未登记读取 Prisma 模型 {{model}}，请先登记清单再使用',
      notReadOnly:
        '跨域只读（ADR-014）：{{module}} 模块对 {{model}} 只允许 findMany / count / aggregate / groupBy，禁止 {{method}}',
    },
    schema: [],
  },
  create(context) {
    const fromFile = context.filename ?? context.getFilename();
    if (fromFile.replaceAll('\\', '/').includes('/test/')) {
      return {};
    }
    const fromModule = moduleOf(fromFile);
    if (!fromModule) {
      return {};
    }
    const allowed = CROSS_DOMAIN_READS.get(fromModule) ?? new Set();

    return {
      CallExpression(node) {
        const callee = node.callee;
        if (callee.type !== 'MemberExpression' || callee.computed) {
          return;
        }
        const methodNode = callee.property;
        if (methodNode.type !== 'Identifier') {
          return;
        }
        const modelNode = callee.object;
        if (modelNode.type !== 'MemberExpression' || modelNode.computed) {
          return;
        }
        if (modelNode.property.type !== 'Identifier') {
          return;
        }
        const model = modelNode.property.name;
        const owner = MODEL_OWNER.get(model);
        if (!owner || owner === fromModule) {
          return;
        }
        if (!isClientRoot(modelNode.object)) {
          return;
        }
        if (!allowed.has(model)) {
          context.report({ node, messageId: 'unregistered', data: { model, module: owner } });
          return;
        }
        if (!READ_METHODS.has(methodNode.name)) {
          context.report({
            node,
            messageId: 'notReadOnly',
            data: { model, module: fromModule, method: methodNode.name },
          });
        }
      },
    };
  },
};

export const mccBoundariesPlugin = {
  rules: {
    'no-module-internals': noModuleInternals,
    'no-kernel-to-business': noKernelToBusiness,
    'no-unregistered-model-read': noUnregisteredModelRead,
  },
};