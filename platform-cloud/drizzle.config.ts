import { defineConfig } from "drizzle-kit";

export default defineConfig({
  // ✅ Scan ALL schema files, including src/audit/schema.ts
  schema: ["./src/**/schema.ts"],
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});