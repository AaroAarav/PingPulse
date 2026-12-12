import { useCallback, useRef, useState } from 'react';
import { createMonitor, listMonitors } from '../api/monitors.js';
import EmptyState from '../components/EmptyState.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import Modal from '../components/Modal.jsx';
import MonitorCard from '../components/MonitorCard.jsx';
import MonitorForm from '../components/MonitorForm.jsx';
import Spinner from '../components/Spinner.jsx';
import StatusFilter from '../components/StatusFilter.jsx';
import SummaryBar from '../components/SummaryBar.jsx';
import usePolling from '../hooks/usePolling.js';
import { getErrorMessage, getFieldErrors } from '../utils/getErrorMessage.js';

export default function Dashboard() {
  const [monitors, setMonitors] = useState([]);
  const [summary, setSummary] = useState({ total: 0, up: 0, down: 0, unknown: 0, paused: 0 });
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshError, setRefreshError] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formServerError, setFormServerError] = useState('');
  const [formFieldErrors, setFormFieldErrors] = useState({});

  const hasLoadedRef = useRef(false);
  const addButtonRef = useRef(null);

  const fetchMonitors = useCallback(async () => {
    try {
      const data = await listMonitors(filter);
      setMonitors(data.monitors);
      setSummary(data.summary);
      setError('');
      setRefreshError('');
      hasLoadedRef.current = true;
    } catch {
      if (hasLoadedRef.current) {
        setRefreshError('Could not refresh. Retrying...');
      } else {
        setError('Could not load monitors');
      }
    } finally {
      setLoading(false);
    }
  }, [filter]);

  usePolling(fetchMonitors, 5000);

  function openAddModal() {
    setFormServerError('');
    setFormFieldErrors({});
    setShowForm(true);
  }

  function closeAddModal() {
    if (submitting) {
      return;
    }
    setShowForm(false);
  }

  async function handleCreateMonitor(values) {
    setSubmitting(true);
    setFormServerError('');
    setFormFieldErrors({});

    try {
      await createMonitor(values);
      setShowForm(false);
      await fetchMonitors();
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      if (Object.keys(fieldErrors).length > 0) {
        setFormFieldErrors(fieldErrors);
      } else {
        setFormServerError(getErrorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="sr-only">Monitors Dashboard</h1>

      <SummaryBar summary={summary} onAddClick={openAddModal} addButtonRef={addButtonRef} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <StatusFilter value={filter} onChange={setFilter} />
        {refreshError && (
          <div className="refresh-banner" role="alert">
            <span className="size-1.5 animate-pulse rounded-full bg-amber-500" aria-hidden="true" />
            {refreshError}
          </div>
        )}
      </div>

      {loading ? (
        <Spinner label="Loading monitors..." />
      ) : error ? (
        <ErrorMessage message={error} onRetry={fetchMonitors} />
      ) : monitors.length === 0 ? (
        filter === 'all' && summary.total === 0 ? (
          <EmptyState
            title="No monitors yet"
            description="Add a URL to start tracking uptime and response time."
            actionLabel="Add your first monitor"
            onAction={openAddModal}
          />
        ) : (
          <EmptyState title="No monitors match this filter" />
        )
      ) : (
        <section
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
          aria-label="Monitors list"
        >
          {monitors.map((monitor) => (
            <MonitorCard key={monitor.id} monitor={monitor} />
          ))}
        </section>
      )}

      {showForm && (
        <Modal title="Add monitor" onClose={closeAddModal} returnFocusRef={addButtonRef}>
          <MonitorForm
            onSubmit={handleCreateMonitor}
            onCancel={closeAddModal}
            submitting={submitting}
            serverError={formServerError}
            serverFieldErrors={formFieldErrors}
          />
        </Modal>
      )}
    </main>
  );
}
