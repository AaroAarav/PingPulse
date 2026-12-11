import * as authService from '../services/auth.service.js';
import asyncHandler from '../utils/asyncHandler.js';

export const register = asyncHandler(async (req, res) => {
  const result = await authService.register({
    name: req.body.name,
    email: req.body.email,
    password: req.body.password,
  });

  return res.status(201).json({ data: result });
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.login({
    email: req.body.email,
    password: req.body.password,
  });

  return res.status(200).json({ data: result });
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await authService.getCurrentUser(req.user.id);

  return res.status(200).json({ data: { user } });
});
