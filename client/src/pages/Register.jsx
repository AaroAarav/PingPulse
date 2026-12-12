import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import BrandMark from '../components/BrandMark.jsx';
import Spinner from '../components/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { getErrorMessage, getFieldErrors } from '../utils/getErrorMessage.js';
import {
  validateConfirmPassword,
  validateEmail,
  validateRegisterForm,
  validateRegisterPassword,
  validateUserName,
} from '../utils/validation.js';

export default function Register() {
  const { user, loading, register } = useAuth();
  const navigate = useNavigate();

  const [values, setValues] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return <Spinner label="Checking session..." fullPage />;
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (serverError) {
      setServerError('');
    }
  }

  function handleBlur(event) {
    const { name, value } = event.target;
    let message = '';
    if (name === 'name') {
      message = validateUserName(value);
    } else if (name === 'email') {
      message = validateEmail(value);
    } else if (name === 'password') {
      message = validateRegisterPassword(value);
    } else if (name === 'confirmPassword') {
      message = validateConfirmPassword(values.password, value);
    }
    setErrors((prev) => ({ ...prev, [name]: message }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const validationErrors = validateRegisterForm(values);
    setErrors(validationErrors);
    setServerError('');

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      await register({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      });
      navigate('/', { replace: true });
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      if (Object.keys(fieldErrors).length > 0) {
        setErrors((prev) => ({ ...prev, ...fieldErrors }));
      } else {
        setServerError(getErrorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 bg-[radial-gradient(ellipse_at_top,var(--color-slate-200)_0%,transparent_60%)] px-4 py-10">
      <section className="w-full max-w-md animate-fade-in" aria-labelledby="register-heading">
        <div className="mb-6 flex flex-col items-center text-center">
          <p>
            <BrandMark />
          </p>
          <h1 id="register-heading" className="mt-5 text-2xl font-semibold tracking-tight text-slate-900">
            Create account
          </h1>
          <p className="mt-1 text-sm text-slate-500">Start tracking uptime and latency in minutes.</p>
        </div>

        <div className="card p-6 sm:p-8">
        <form className="form" onSubmit={handleSubmit} noValidate>
          <div className="form-field">
            <label htmlFor="register-name">Name</label>
            <input
              id="register-name"
              name="name"
              type="text"
              autoComplete="name"
              value={values.name}
              onChange={handleChange}
              onBlur={handleBlur}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'register-name-error' : undefined}
              disabled={submitting}
            />
            {errors.name && (
              <p id="register-name-error" className="field-error">
                {errors.name}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="register-email">Email</label>
            <input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              value={values.email}
              onChange={handleChange}
              onBlur={handleBlur}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'register-email-error' : undefined}
              disabled={submitting}
            />
            {errors.email && (
              <p id="register-email-error" className="field-error">
                {errors.email}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="register-password">Password</label>
            <input
              id="register-password"
              name="password"
              type="password"
              autoComplete="new-password"
              value={values.password}
              onChange={handleChange}
              onBlur={handleBlur}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'register-password-error' : undefined}
              disabled={submitting}
            />
            {errors.password && (
              <p id="register-password-error" className="field-error">
                {errors.password}
              </p>
            )}
          </div>

          <div className="form-field">
            <label htmlFor="register-confirm-password">Confirm password</label>
            <input
              id="register-confirm-password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={values.confirmPassword}
              onChange={handleChange}
              onBlur={handleBlur}
              aria-invalid={Boolean(errors.confirmPassword)}
              aria-describedby={
                errors.confirmPassword ? 'register-confirm-password-error' : undefined
              }
              disabled={submitting}
            />
            {errors.confirmPassword && (
              <p id="register-confirm-password-error" className="field-error">
                {errors.confirmPassword}
              </p>
            )}
          </div>

          {serverError && (
            <div className="alert alert-error" role="alert">
              {serverError}
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>
        </div>

        <p className="mt-6 text-center text-sm text-slate-500">
          Already have an account?{' '}
          <Link
            to="/login"
            className="rounded font-medium text-indigo-700 underline-offset-4 hover:text-indigo-800 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </section>
    </main>
  );
}
