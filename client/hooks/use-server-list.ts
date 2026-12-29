"use client";

import type { PaginatedList } from "@/services/repositories/admin-lists-api";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

const EMPTY: PaginatedList<never> = {
  items: [],
  total: 0,
  page: 1,
  pageSize: 10,
  totalPages: 1,
  rangeStart: 0,
  rangeEnd: 0,
};

export function useServerList<T>(input: {
  enabled: boolean;
  queryKey: unknown[];
  resetKey: string;
  pageSize?: number;
  fetchPage: (page: number, pageSize: number) => Promise<PaginatedList<T>>;
}) {
  const [page, setPageState] = useState(1);
  const [pageSize, setPageSizeState] = useState(input.pageSize ?? 10);
  const [seenResetKey, setSeenResetKey] = useState(input.resetKey);

  if (seenResetKey !== input.resetKey) {
    setSeenResetKey(input.resetKey);
    setPageState(1);
  }

  const query = useQuery({
    queryKey: [...input.queryKey, page, pageSize],
    queryFn: () => input.fetchPage(page, pageSize),
    enabled: input.enabled,
    // Keep previous rows only when paging within the exact same tenant/filter
    // resetKey so switching hosts never flashes another tenant's rows.
    placeholderData: (previous, previousQuery) => {
      if (!previous || !previousQuery) {
        return undefined;
      }
      const prevKey = previousQuery.queryKey;
      const sameScope =
        prevKey.length >= input.queryKey.length &&
        input.queryKey.every((part, idx) => prevKey[idx] === part);
      return sameScope ? previous : undefined;
    },
  });

  const data = query.data ?? (EMPTY as PaginatedList<T>);

  if (query.data && query.data.page < page) {
    setPageState(query.data.page);
  }

  return {
    items: data.items,
    page: Math.min(page, data.totalPages),
    pageSize,
    totalPages: data.totalPages,
    totalItems: data.total,
    rangeStart: data.rangeStart,
    rangeEnd: data.rangeEnd,
    setPage: setPageState,
    setPageSize: (next: number) => {
      setPageSizeState(next);
      setPageState(1);
    },
    isPending: query.isPending,
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
  };
}
