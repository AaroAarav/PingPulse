export function getErrorMessage(err) {
  if (!err?.response) {
    return 'Cannot reach the server';
  }

  return err.response.data?.error?.message || 'Something went wrong';
}

export function getFieldErrors(err) {
  const details = err?.response?.data?.error?.details;
  if (!Array.isArray(details)) {
    return {};
  }

  const fieldErrors = {};
  for (const item of details) {
    if (item?.field && item?.message && !fieldErrors[item.field]) {
      fieldErrors[item.field] = item.message;
    }
  }

  return fieldErrors;
}
