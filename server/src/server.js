import mongoose from 'mongoose';
import { createApp } from './app.js';
import connectDB from './config/db.js';
import env from './config/env.js';
import scheduler from './services/scheduler.service.js';
import logger from './utils/logger.js';

let server = null;
let isShuttingDown = false;

async function shutdown(signal) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  logger.info(`Received ${signal}, shutting down gracefully`);

  try {
    if (server) {
      await new Promise((resolve) => {
        server.close(resolve);
      });
    }

    await scheduler.stop(15000);
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    logger.error('Error during shutdown:', err.stack || err);
    process.exit(1);
  }
}

process.on('SIGTERM', () => {
  shutdown('SIGTERM');
});

process.on('SIGINT', () => {
  shutdown('SIGINT');
});

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection:', reason?.stack || reason);
  process.exit(1);
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception:', error.stack || error);
  process.exit(1);
});

async function startServer() {
  await connectDB();
  scheduler.start();

  const app = createApp();
  server = app.listen(env.port, () => {
    logger.info(`Server listening on port ${env.port}`);
  });
}

startServer().catch((error) => {
  logger.error('Server failed to start', error.stack || error);
  process.exitCode = 1;
});
