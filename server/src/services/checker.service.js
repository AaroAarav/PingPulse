import axios from 'axios';
import env from '../config/env.js';
import { assertPublicUrl } from '../utils/ssrfGuard.js';

const USER_AGENT = 'PingPulse/1.0';
const MAX_REDIRECTS = 5;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function classifyAxiosError(err, signal) {
  let error = 'network_error';

  // AbortSignal.timeout surfaces as ERR_CANCELED in axios, so check signal.aborted first.
  if (signal.aborted || err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
    error = 'timeout';
  } else if (err.code === 'ENOTFOUND' || err.code === 'EAI_AGAIN') {
    error = 'dns_error';
  } else if (err.code === 'ECONNREFUSED' || err.code === 'ECONNRESET') {
    error = 'connection_refused';
  }

  return {
    result: {
      status: 'down',
      statusCode: null,
      responseTimeMs: null,
      error,
    },
    retryable: true,
  };
}

async function runAttempt(startUrl, { timeoutMs, allowPrivateTargets }) {
  const signal = AbortSignal.timeout(timeoutMs);
  const startTime = Date.now();
  let currentUrl = startUrl;

  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    try {
      await assertPublicUrl(currentUrl, { allowPrivateTargets });
    } catch {
      return {
        result: {
          status: 'down',
          statusCode: null,
          responseTimeMs: null,
          error: 'blocked_address',
        },
        retryable: false,
      };
    }

    let response;
    try {
      response = await axios.get(currentUrl, {
        headers: { 'User-Agent': USER_AGENT },
        responseType: 'stream',
        validateStatus: () => true,
        maxRedirects: 0,
        signal,
      });
    } catch (err) {
      return classifyAxiosError(err, signal);
    }

    // Destroy the response stream immediately after headers arrive so bodies are never downloaded.
    if (response.data && typeof response.data.destroy === 'function') {
      response.data.destroy();
    }

    const location = response.headers?.location;
    if (REDIRECT_STATUSES.has(response.status) && location) {
      if (redirects === MAX_REDIRECTS) {
        return {
          result: {
            status: 'down',
            statusCode: null,
            responseTimeMs: null,
            error: 'too_many_redirects',
          },
          retryable: false,
        };
      }

      let nextUrl;
      try {
        nextUrl = new URL(location, currentUrl);
      } catch {
        return {
          result: {
            status: 'down',
            statusCode: null,
            responseTimeMs: null,
            error: 'blocked_address',
          },
          retryable: false,
        };
      }

      if (nextUrl.protocol !== 'http:' && nextUrl.protocol !== 'https:') {
        return {
          result: {
            status: 'down',
            statusCode: null,
            responseTimeMs: null,
            error: 'blocked_address',
          },
          retryable: false,
        };
      }

      currentUrl = nextUrl.href;
      continue;
    }

    const responseTimeMs = Math.max(0, Date.now() - startTime);
    if (response.status >= 200 && response.status <= 299) {
      return {
        result: {
          status: 'up',
          statusCode: response.status,
          responseTimeMs,
          error: null,
        },
        retryable: false,
      };
    }

    return {
      result: {
        status: 'down',
        statusCode: response.status,
        responseTimeMs,
        error: 'unexpected_status',
      },
      retryable: false,
    };
  }

  return {
    result: {
      status: 'down',
      statusCode: null,
      responseTimeMs: null,
      error: 'too_many_redirects',
    },
    retryable: false,
  };
}

export async function check(monitor, options = {}) {
  const timeoutMs = options.timeoutMs ?? env.checkTimeoutMs;
  const retryDelayMs = options.retryDelayMs ?? env.checkRetryDelayMs;
  const allowPrivateTargets = options.allowPrivateTargets ?? env.allowPrivateTargets;
  const url = typeof monitor === 'string' ? monitor : monitor.url;

  const first = await runAttempt(url, { timeoutMs, allowPrivateTargets });
  if (!first.retryable) {
    return first.result;
  }

  if (retryDelayMs > 0) {
    await sleep(retryDelayMs);
  }

  const second = await runAttempt(url, { timeoutMs, allowPrivateTargets });
  return second.result;
}

export default { check };
