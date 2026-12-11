function write(level, values) {
  if (process.env.NODE_ENV === 'test') {
    return;
  }

  console[level](`[${new Date().toISOString()}]`, ...values);
}

const logger = {
  info: (...values) => write('log', values),
  warn: (...values) => write('warn', values),
  error: (...values) => write('error', values),
};

export default logger;
