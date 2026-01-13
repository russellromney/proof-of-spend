import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { db } from "./index";

console.log("Running migrations...");

try {
  migrate(db, { migrationsFolder: "./drizzle" });
  console.log("✓ Migrations completed");
  process.exit(0);
} catch (error) {
  console.error("✗ Migration failed:", error);
  process.exit(1);
}
