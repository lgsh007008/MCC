'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ApiSchemas } from '@mcc/shared';
import { Select, type SelectOption } from '@/components/ui/select';
import { api } from '@/lib/api';
import { currentUserId } from '@/lib/auth/session';

// 负责人下拉（ADR-021 / R-账号与权限-008）：业务单据与主数据的归属人。
// 选项统一取 GET /api/v1/users/options（仅启用账号）；编辑历史记录时若原负责人已停用，
// 用快照姓名补一个选项，保证不回退为空、可直接改派。

type UserOption = ApiSchemas['UserOptionDto'];

export function useUserOptions() {
  return useQuery({
    queryKey: ['user-options'],
    queryFn: async (): Promise<UserOption[]> => {
      const { data, response } = await api.GET('/api/v1/users/options');
      if (!response.ok || !data) {
        throw new Error('人员加载失败');
      }
      return data.items;
    },
    staleTime: 60_000,
  });
}

// 新建默认当前登录人；会话在刷新后异步恢复，首次渲染拿不到用户 id 时补填一次。
export function useOwnerId(initialOwnerId?: string): [string, (value: string) => void] {
  const [ownerId, setOwnerId] = useState(initialOwnerId ?? currentUserId() ?? '');
  useEffect(() => {
    if (!initialOwnerId && !ownerId) {
      const id = currentUserId();
      if (id) {
        setOwnerId(id);
      }
    }
  }, [initialOwnerId, ownerId]);
  return [ownerId, setOwnerId];
}

export function OwnerSelect({
  id,
  value,
  onChange,
  fallbackName,
  placeholder = '请选择负责人',
  disabled,
  className,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  fallbackName?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}): React.ReactElement {
  const query = useUserOptions();
  const options: SelectOption[] = [
    { value: '', label: query.isLoading ? '负责人加载中…' : placeholder },
  ];
  const seen = new Set<string>();
  for (const item of query.data ?? []) {
    seen.add(item.id);
    options.push({ value: item.id, label: item.name });
  }
  if (value && !seen.has(value)) {
    options.push({ value, label: `${fallbackName ?? '原负责人'}（原负责人）` });
  }
  return (
    <Select
      id={id}
      value={value}
      onChange={onChange}
      options={options}
      disabled={disabled}
      className={className}
    />
  );
}
