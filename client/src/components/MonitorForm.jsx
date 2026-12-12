import { useEffect, useState } from 'react';
import {
  ALLOWED_INTERVALS,
  validateIntervalMinutes,
  validateMonitorForm,
  validateMonitorName,
  validateMonitorUrl,
} from '../utils/validation.js';

export default function MonitorForm({
  initial = null,
  onSubmit,
  onCancel,
  submitting = false,
  serverError = '',
  serverFieldErrors = {},
}) {
  const [values, setValues] = useState({
    name: initial?.name || '',
    url: initial?.url || '',
    intervalMinutes: initial?.intervalMinutes ?? 5,
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (serverFieldErrors && Object.keys(serverFieldErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...serverFieldErrors }));
    }
  }, [serverFieldErrors]);

  function handleChange(event) {
    const { name, value } = event.target;
    const nextValue = name === 'intervalMinutes' ? Number(value) : value;
    setValues((prev) => ({ ...prev, [name]: nextValue }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  }

  function handleBlur(event) {
    const { name, value } = event.target;
    let message = '';
    if (name === 'name') {
      message = validateMonitorName(value);
    } else if (name === 'url') {
      message = validateMonitorUrl(value);
    } else if (name === 'intervalMinutes') {
      message = validateIntervalMinutes(value);
    }
    setErrors((prev) => ({ ...prev, [name]: message }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    const validationErrors = validateMonitorForm(values);
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    onSubmit({
      name: values.name.trim(),
      url: values.url.trim(),
      intervalMinutes: Number(values.intervalMinutes),
    });
  }

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <div className="form-field">
        <label htmlFor="monitor-name">Name</label>
        <input
          id="monitor-name"
          name="name"
          type="text"
          placeholder="My API"
          value={values.name}
          onChange={handleChange}
          onBlur={handleBlur}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? 'monitor-name-error' : undefined}
          disabled={submitting}
        />
        {errors.name && (
          <p id="monitor-name-error" className="field-error">
            {errors.name}
          </p>
        )}
      </div>

      <div className="form-field">
        <label htmlFor="monitor-url">URL</label>
        <input
          id="monitor-url"
          name="url"
          type="url"
          className="font-mono"
          spellCheck={false}
          placeholder="https://api.example.com/health"
          value={values.url}
          onChange={handleChange}
          onBlur={handleBlur}
          aria-invalid={Boolean(errors.url)}
          aria-describedby={errors.url ? 'monitor-url-error' : undefined}
          disabled={submitting}
        />
        {errors.url && (
          <p id="monitor-url-error" className="field-error">
            {errors.url}
          </p>
        )}
      </div>

      <div className="form-field">
        <label htmlFor="monitor-interval">Check interval</label>
        <select
          id="monitor-interval"
          name="intervalMinutes"
          value={values.intervalMinutes}
          onChange={handleChange}
          onBlur={handleBlur}
          aria-invalid={Boolean(errors.intervalMinutes)}
          aria-describedby={errors.intervalMinutes ? 'monitor-interval-error' : undefined}
          disabled={submitting}
        >
          {ALLOWED_INTERVALS.map((minutes) => (
            <option key={minutes} value={minutes}>
              Every {minutes} {minutes === 1 ? 'minute' : 'minutes'}
            </option>
          ))}
        </select>
        {errors.intervalMinutes && (
          <p id="monitor-interval-error" className="field-error">
            {errors.intervalMinutes}
          </p>
        )}
      </div>

      {serverError && (
        <div className="alert alert-error" role="alert">
          {serverError}
        </div>
      )}

      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={submitting}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Saving...' : 'Save'}
        </button>
      </div>
    </form>
  );
}
