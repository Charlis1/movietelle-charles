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
    placeholderData: (previous) => previous,
  });

  const data = query.data ?? (EMPTY as PaginatedList<T>);

  return {
    items: data.items,
    page,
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
