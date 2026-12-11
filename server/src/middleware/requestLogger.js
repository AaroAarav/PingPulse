import logger from '../utils/logger.js';

export default function requestLogger(req, res, next) {
  const startedAt = Date.now();

  res.on('finish', () => {
    const line = `${req.method} ${req.path} ${res.statusCode} ${Date.now() - startedAt}ms`;

    if (res.statusCode >= 500) {
      logger.error(line);
    } else if (res.statusCode >= 400) {
      logger.warn(line);
    } else {
      logger.info(line);
    }
  });

  next();
}
