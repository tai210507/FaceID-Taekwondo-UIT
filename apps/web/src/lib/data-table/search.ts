import { z } from "zod";

export const PAGE_SIZES = [10, 20, 50] as const;
export const DEFAULT_PAGE_SIZE = 20;

/** A table's sort and page in the URL. A malformed value falls back to the default instead of failing the route. */
export const DataTableSearchSchema = z.object({
  sort: z
    .array(z.object({ id: z.string(), desc: z.boolean() }))
    .optional()
    .catch(undefined),
  page: z.number().int().min(1).optional().catch(undefined),
  perPage: z
    .union(PAGE_SIZES.map((n) => z.literal(n)))
    .optional()
    .catch(undefined),
});

export type DataTableSearch = z.infer<typeof DataTableSearchSchema>;
