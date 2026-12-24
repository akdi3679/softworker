import { pgSchema } from "drizzle-orm/pg-core";
/**
 * ADR-020. v1-foodlab: EMPTY SKELETON (DEVIATIONS §8).
 * The schema namespace and package boundary exist so lock 8/13 hold.
 * Zero tables, zero routes, zero rows in this milestone.
 */
export const discoverySchema = pgSchema("discovery");