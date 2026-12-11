import ApiError from '../utils/ApiError.js';
import env from '../config/env.js';
import logger from '../utils/logger.js';

function getErrorDetails(error) {
  if (error instanceof ApiError && error.details) {
    return error.details;
  }

  if (error.name === 'ValidationError' && error.errors) {
    return Object.entries(error.errors).map(([field, value]) => ({
      field,
      message: value.message,
    }));
  }

  return undefined;
}

export default function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  let statusCode = 500;
  let message = 'Internal server error';

  if (error instanceof ApiError) {
    statusCode = error.statusCode;
    message = error.message;
  } else if (error.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation failed';
  } else if (error.name === 'CastError') {
    statusCode = error.path === '_id' ? 404 : 400;
    message = error.path === '_id' ? 'Monitor not found' : `Invalid value for ${error.path}`;
  } else if (error.code === 11000) {
    statusCode = 409;
    message = error.keyPattern && error.keyPattern.email
      ? 'Email already registered'
      : 'You already monitor this URL';
  } else if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Invalid or expired token';
  } else if (error.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Invalid JSON body';
  } else if (error.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request body too large';
  }

  if (statusCode >= 500) {
    logger.error(error.stack || error);
  } else {
    logger.warn(`${statusCode} ${message}`);
  }

  const body = { error: { message } };
  const details = getErrorDetails(error);
  if (details) {
    body.error.details = details;
  }
  const isProduction = (process.env.NODE_ENV || env.nodeEnv) === 'production';
  if (statusCode === 500 && !isProduction) {
    body.error.stack = error.stack;
  }

  return res.status(statusCode).json(body);
}
