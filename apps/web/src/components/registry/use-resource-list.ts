"use client";

import { useEffect, useState } from "react";
import { ApiError, type ListQuery, type PageMeta, type Paginated } from "@/lib/api";
import { useAuth } from "@/lib/auth/auth-context";

export function useResourceList<T>(
  load: (query: ListQuery, signal: AbortSignal) => Promise<Paginated<T>>,
  defaultSort: string,
  options?: { pageSize?: number },
) {
  const { activeCompanyId, role } = useAuth();
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [active, setActive] = useState<"true" | "false" | "all">("true");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(options?.pageSize ?? 20);
  const [sort, setSort] = useState(defaultSort);
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  const [rows, setRows] = useState<T[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [trackedCompany, setTrackedCompany] = useState(activeCompanyId);
  if (trackedCompany !== activeCompanyId) {
    setTrackedCompany(activeCompanyId);
    setPage(1);
  }
  const requestKey = [page, pageSize, debounced, active, sort, order, activeCompanyId, reloadKey].join("|");
  const [trackedRequest, setTrackedRequest] = useState(requestKey);
  if (trackedRequest !== requestKey) {
    setTrackedRequest(requestKey);
    setLoading(true);
    setError(null);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!role) return;
    const controller = new AbortController();
    load({ page, pageSize, search: debounced, active, sort, order }, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setRows(result.data);
        setMeta(result.meta);
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return;
        setRows([]);
        setError(caught instanceof ApiError ? caught.message : "Não foi possível carregar a lista.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [active, activeCompanyId, debounced, load, order, page, pageSize, reloadKey, role, sort]);

  function toggleSort(sortKey: string) {
    if (sort === sortKey) setOrder((current) => (current === "asc" ? "desc" : "asc"));
    else {
      setSort(sortKey);
      setOrder("asc");
    }
    setPage(1);
  }

  function setSortOrder(nextSort: string, nextOrder: "asc" | "desc") {
    setSort(nextSort);
    setOrder(nextOrder);
    setPage(1);
  }

  return {
    rows,
    meta,
    loading,
    error,
    search,
    setSearch,
    active,
    setActive: (value: "true" | "false" | "all") => {
      setActive(value);
      setPage(1);
    },
    page,
    setPage,
    pageSize,
    setPageSize: (value: number) => {
      setPageSize(value);
      setPage(1);
    },
    sort,
    order,
    toggleSort,
    setSortOrder,
    reload: () => setReloadKey((current) => current + 1),
  };
}

export type ResourceList<T> = ReturnType<typeof useResourceList<T>>;
