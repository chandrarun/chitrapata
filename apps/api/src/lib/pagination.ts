export function parsePagination(query: Record<string, unknown>, opts?: { maxPageSize?: number }) {
  const maxPageSize = opts?.maxPageSize ?? 100;
  const page = Math.max(1, Number(query.page ?? 1) || 1);
  const pageSize = Math.min(maxPageSize, Math.max(1, Number(query.pageSize ?? 20) || 20));
  const skip = (page - 1) * pageSize;
  return { page, pageSize, skip };
}

export function paginate<T>(data: T[], total: number, page: number, pageSize: number) {
  return {
    data,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize) || 0,
    },
  };
}
