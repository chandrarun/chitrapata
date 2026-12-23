import { z } from 'zod';

export const LocalizedTextSchema = z.object({
  kn: z.string().optional(),
  en: z.string().optional(),
});
export type LocalizedText = z.infer<typeof LocalizedTextSchema>;

export const PaginationMetaSchema = z.object({
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});
export type PaginationMeta = z.infer<typeof PaginationMetaSchema>;

export function paginatedResponseSchema<T extends z.ZodTypeAny>(item: T) {
  return z.object({
    data: z.array(item),
    pagination: PaginationMetaSchema,
  });
}

export type ApiListResponse<T> = {
  data: T[];
  pagination: PaginationMeta;
};

export type ApiError = {
  statusCode: number;
  message: string;
  error?: string;
};
