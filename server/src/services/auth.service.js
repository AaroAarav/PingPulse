import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import User from '../models/User.js';
import ApiError from '../utils/ApiError.js';

const passwordCost = 10;
const dummyPasswordHash = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

function createAuthResponse(user) {
  const token = jwt.sign(
    { sub: user.id },
    env.jwtSecret,
    {
      algorithm: 'HS256',
      expiresIn: env.jwtExpiresIn,
    },
  );

  return { token, user };
}

export async function register({ name, email, password }) {
  const passwordHash = await bcrypt.hash(password, passwordCost);
  const user = await User.create({ name, email, passwordHash });

  return createAuthResponse(user);
}

export async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const passwordHash = user ? user.passwordHash : dummyPasswordHash;
  const passwordMatches = await bcrypt.compare(password, passwordHash);

  if (!user || !passwordMatches) {
    throw new ApiError(401, 'Invalid email or password');
  }

  return createAuthResponse(user);
}

export async function getCurrentUser(userId) {
  const user = await User.findById(userId);

  if (!user) {
    throw new ApiError(401, 'Invalid or expired token');
  }

  return user;
}
