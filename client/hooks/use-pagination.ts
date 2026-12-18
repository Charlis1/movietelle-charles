"use client";

import { useState } from "react";

export interface PaginationOptions {
  pageSize?: number;
  resetKey?: string;
}

export interface PaginationResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalPages: number;
  totalItems: number;
  rangeStart: number;
  rangeEnd: number;
  setPage: (page: number) => void;
  setPageSize: (pageSize: number) => void;
}

export function usePagination<T>(
  source: T[],
  { pageSize: initialPageSize = 10, resetKey = "" }: PaginationOptions = {},
): PaginationResult<T> {
  const [page, setPageState] = useState(1);
  const [pageSize, setPageSizeState] = useState(initialPageSize);
  const [seenResetKey, setSeenResetKey] = useState(resetKey);

  if (seenResetKey !== resetKey) {
    setSeenResetKey(resetKey);
    setPageState(1);
  }

  const totalItems = source.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const currentPage = Math.min(Math.max(page, 1), totalPages);
  if (currentPage !== page) {
    setPageState(currentPage);
  }

  const rangeStart = totalItems ? (currentPage - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(currentPage * pageSize, totalItems);
  const items = source.slice(rangeStart - 1, rangeEnd);

  return {
    items,
    page: currentPage,
    pageSize,
    totalPages,
    totalItems,
    rangeStart,
    rangeEnd,
    setPage: setPageState,
    setPageSize: (nextPageSize) => {
      setPageSizeState(nextPageSize);
      setPageState(1);
    },
  };
}
