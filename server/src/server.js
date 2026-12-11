import { createApp } from './app.js';
import connectDB from './config/db.js';
import env from './config/env.js';
import logger from './utils/logger.js';

async function startServer() {
  await connectDB();

  const app = createApp();
  app.listen(env.port, () => {
    logger.info(`Server listening on port ${env.port}`);
  });
}

startServer().catch((error) => {
  logger.error('Server failed to start', error.stack || error);
  process.exitCode = 1;
});
