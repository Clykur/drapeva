import "./config/env.js";
import app from "./app.js";
import { startBackupScheduler, stopBackupScheduler } from "./utils/backup.js";
import { startInventoryScheduler, stopInventoryScheduler } from "./routes/inventory.js";
import { logger } from "./utils/logger.js";

const PORT = process.env.PORT || 5000;

// Start background schedulers
startBackupScheduler();
startInventoryScheduler();

const server = app.listen(PORT, () => {
  logger.info("DRAPEVA Backend Server started", {
    port: Number(PORT),
    env: process.env.NODE_ENV || "development",
  });
});

function shutdown(signal: string) {
  logger.info(`${signal} received — shutting down gracefully`);
  stopBackupScheduler();
  stopInventoryScheduler();
  server.close(() => {
    logger.info("Server shut down cleanly");
    process.exit(0);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
