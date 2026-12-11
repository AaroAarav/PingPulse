export const ALLOWED_INTERVALS = [1, 5, 10, 30, 60];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateUserName(value) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (trimmed.length < 1 || trimmed.length > 50) {
    return 'Name must be 1-50 characters';
  }
  return '';
}

export function validateEmail(value) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed || trimmed.length > 254 || !EMAIL_PATTERN.test(trimmed)) {
    return 'Enter a valid email address';
  }
  return '';
}

export function validateRegisterPassword(value) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 72) {
    return 'Password must be 8-72 characters';
  }
  return '';
}

export function validateLoginPassword(value) {
  if (typeof value !== 'string' || value.length === 0) {
    return 'Password is required';
  }
  return '';
}

export function validateConfirmPassword(password, confirmPassword) {
  if (confirmPassword !== password) {
    return 'Passwords do not match';
  }
  return '';
}

export function validateMonitorName(value) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (trimmed.length < 1 || trimmed.length > 60) {
    return 'Name must be 1-60 characters';
  }
  return '';
}

export function validateMonitorUrl(value) {
  const trimmed = typeof value === 'string' ? value.trim() : '';

  if (trimmed.length > 2048) {
    return 'URL must be 2048 characters or fewer';
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return 'URL must start with http:// or https://';
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return 'URL must start with http:// or https://';
  }

  if (parsed.username || parsed.password) {
    return 'URL must not contain credentials';
  }

  return '';
}

export function validateIntervalMinutes(value) {
  const num = Number(value);
  if (!Number.isInteger(num) || !ALLOWED_INTERVALS.includes(num)) {
    return 'Interval must be one of 1, 5, 10, 30, 60';
  }
  return '';
}

export function validateLoginForm(values) {
  const errors = {};
  const emailError = validateEmail(values.email);
  const passwordError = validateLoginPassword(values.password);

  if (emailError) errors.email = emailError;
  if (passwordError) errors.password = passwordError;

  return errors;
}

export function validateRegisterForm(values) {
  const errors = {};
  const nameError = validateUserName(values.name);
  const emailError = validateEmail(values.email);
  const passwordError = validateRegisterPassword(values.password);
  const confirmError = validateConfirmPassword(values.password, values.confirmPassword);

  if (nameError) errors.name = nameError;
  if (emailError) errors.email = emailError;
  if (passwordError) errors.password = passwordError;
  if (confirmError) errors.confirmPassword = confirmError;

  return errors;
}

export function validateMonitorForm(values) {
  const errors = {};
  const nameError = validateMonitorName(values.name);
  const urlError = validateMonitorUrl(values.url);
  const intervalError = validateIntervalMinutes(values.intervalMinutes);

  if (nameError) errors.name = nameError;
  if (urlError) errors.url = urlError;
  if (intervalError) errors.intervalMinutes = intervalError;

  return errors;
}
