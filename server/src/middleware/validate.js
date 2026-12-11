import { validationResult } from 'express-validator';

export default function validate(req, res, next) {
  const result = validationResult(req);

  if (result.isEmpty()) {
    return next();
  }

  const details = result.array().map((error) => ({
    field: error.path,
    message: error.msg,
  }));

  return res.status(400).json({
    error: {
      message: 'Validation failed',
      details,
    },
  });
}
