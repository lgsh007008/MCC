// 能力契约（ADR-018）：模块依赖按能力名声明，不写 moduleKey。
// 契约 = 能力名（如 customer_directory）；provides 声明谁提供，requires 声明谁需要。
// 本文件只做纯函数校验，不读写数据库，便于单测覆盖。

export interface AbilityDeclaration {
  moduleKey: string;
  provides?: readonly string[];
  requires?: readonly string[];
}

export interface AbilityCheckResult {
  /** 缺少提供者的能力名（升序） */
  missing: string[];
  /** 出现多个提供者的能力位（升序；只针对本次启用集合与已启用模块的冲突） */
  conflicts: string[];
}

/**
 * 校验本次要启用的模块能否与已启用模块共存：
 * 1. requires 必须由「已启用模块 + 本次启用集合」的 provides 覆盖；
 * 2. 同一能力位只能有一个提供者（本次启用模块与已启用模块、或多个本次启用模块之间不得重复）。
 * 已启用模块之间的历史冲突不在此判定（只校验本次动作）。
 */
export function checkAbilities(
  declarations: readonly AbilityDeclaration[],
  enabledModuleKeys: readonly string[],
  candidateModuleKeys: readonly string[],
): AbilityCheckResult {
  const byKey = new Map(declarations.map((item) => [item.moduleKey, item]));
  const candidates = new Set(candidateModuleKeys);

  // 已启用模块的能力位（历史数据视为事实，多提供者不在此报错）
  const providers = new Map<string, string>();
  for (const moduleKey of enabledModuleKeys) {
    for (const ability of byKey.get(moduleKey)?.provides ?? []) {
      if (!providers.has(ability)) {
        providers.set(ability, moduleKey);
      }
    }
  }

  // 候选模块提供的能力位：与已启用模块或其他候选模块重复即冲突
  const conflicts = new Set<string>();
  for (const moduleKey of candidates) {
    for (const ability of byKey.get(moduleKey)?.provides ?? []) {
      const existing = providers.get(ability);
      if (existing !== undefined && existing !== moduleKey) {
        conflicts.add(ability);
      }
      providers.set(ability, moduleKey);
    }
  }

  // 候选模块的依赖：由已启用模块或候选集合共同满足
  const available = new Set(providers.keys());
  const missing = new Set<string>();
  for (const moduleKey of candidates) {
    for (const ability of byKey.get(moduleKey)?.requires ?? []) {
      if (!available.has(ability)) {
        missing.add(ability);
      }
    }
  }

  return {
    missing: [...missing].sort(),
    conflicts: [...conflicts].sort(),
  };
}
