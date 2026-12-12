import { useCallback, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  deleteMonitor,
  getChart,
  getChecks,
  getMonitor,
  getStats,
  runCheck,
  toggleMonitor,
  updateMonitor,
} from '../api/monitors.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import LatencyChart from '../components/LatencyChart.jsx';
import Modal from '../components/Modal.jsx';
import MonitorForm from '../components/MonitorForm.jsx';
import RangeSelector from '../components/RangeSelector.jsx';
import RecentChecksTable from '../components/RecentChecksTable.jsx';
import Spinner from '../components/Spinner.jsx';
import StatsPanel from '../components/StatsPanel.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import usePolling from '../hooks/usePolling.js';
import { getErrorMessage, getFieldErrors } from '../utils/getErrorMessage.js';

export default function MonitorDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [monitor, setMonitor] = useState(null);
  const [stats, setStats] = useState(null);
  const [chart, setChart] = useState({ points: [], sampled: false });
  const [checks, setChecks] = useState({ items: [], page: 1, totalPages: 0, total: 0 });

  const [range, setRange] = useState('24h');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [monitorError, setMonitorError] = useState('');
  const [statsError, setStatsError] = useState('');
  const [chartError, setChartError] = useState('');
  const [checksError, setChecksError] = useState('');
  const [refreshError, setRefreshError] = useState('');
  const [actionError, setActionError] = useState('');

  const [checking, setChecking] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editServerError, setEditServerError] = useState('');
  const [editFieldErrors, setEditFieldErrors] = useState({});
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const hasLoadedRef = useRef(false);
  const editButtonRef = useRef(null);
  const deleteButtonRef = useRef(null);

  const fetchAll = useCallback(async () => {
    const [monitorRes, statsRes, chartRes, checksRes] = await Promise.allSettled([
      getMonitor(id),
      getStats(id, range),
      getChart(id, range),
      getChecks(id, range, page, 20),
    ]);

    if (monitorRes.status === 'rejected') {
      if (monitorRes.reason?.response?.status === 404) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      if (hasLoadedRef.current) {
        setRefreshError('Could not refresh. Retrying...');
      } else {
        setMonitorError(getErrorMessage(monitorRes.reason));
      }
      setLoading(false);
      return;
    }

    setNotFound(false);
    setMonitorError('');
    setMonitor(monitorRes.value.monitor);

    let anyPanelFailed = false;

    if (statsRes.status === 'fulfilled') {
      setStats(statsRes.value);
      setStatsError('');
    } else {
      anyPanelFailed = true;
      if (!hasLoadedRef.current) {
        setStatsError('Could not load stats');
      }
    }

    if (chartRes.status === 'fulfilled') {
      setChart(chartRes.value);
      setChartError('');
    } else {
      anyPanelFailed = true;
      if (!hasLoadedRef.current) {
        setChartError('Could not load chart');
      }
    }

    if (checksRes.status === 'fulfilled') {
      setChecks(checksRes.value);
      setChecksError('');
    } else {
      anyPanelFailed = true;
      if (!hasLoadedRef.current) {
        setChecksError('Could not load checks');
      }
    }

    if (hasLoadedRef.current && anyPanelFailed) {
      setRefreshError('Could not refresh. Retrying...');
    } else {
      setRefreshError('');
    }

    hasLoadedRef.current = true;
    setLoading(false);
  }, [id, range, page]);

  usePolling(fetchAll, 30000);

  function handleRangeChange(nextRange) {
    setRange(nextRange);
    setPage(1);
  }

  async function handleCheckNow() {
    setChecking(true);
    setActionError('');

    try {
      const data = await runCheck(id);
      setMonitor(data.monitor);
      await fetchAll();
    } catch (err) {
      setActionError(getErrorMessage(err));
    } finally {
      setChecking(false);
    }
  }

  async function handleToggle() {
    setToggling(true);
    setActionError('');

    try {
      const data = await toggleMonitor(id);
      setMonitor(data.monitor);
    } catch (err) {
      setActionError(getErrorMessage(err));
    } finally {
      setToggling(false);
    }
  }

  function openEditModal() {
    setEditServerError('');
    setEditFieldErrors({});
    setShowEdit(true);
  }

  function closeEditModal() {
    if (savingEdit) {
      return;
    }
    setShowEdit(false);
  }

  async function handleSaveEdit(values) {
    setSavingEdit(true);
    setEditServerError('');
    setEditFieldErrors({});

    try {
      const data = await updateMonitor(id, values);
      setMonitor(data.monitor);
      setShowEdit(false);
    } catch (err) {
      if (err?.response?.status === 404) {
        setShowEdit(false);
        setNotFound(true);
        return;
      }

      const fieldErrors = getFieldErrors(err);
      if (Object.keys(fieldErrors).length > 0) {
        setEditFieldErrors(fieldErrors);
      } else {
        setEditServerError(getErrorMessage(err));
      }
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete() {
    setDeleting(true);
    setActionError('');

    try {
      await deleteMonitor(id);
      navigate('/', { replace: true });
    } catch (err) {
      setShowDelete(false);
      setActionError(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  const pageClass = 'mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8';

  if (loading) {
    return (
      <main className={pageClass}>
        <Spinner label="Loading monitor..." />
      </main>
    );
  }

  if (notFound) {
    return (
      <main className={pageClass}>
        <section className="card flex flex-col items-center px-6 py-14 text-center">
          <p className="font-mono text-sm font-medium text-slate-500">404</p>
          <h1 className="mt-2 text-xl font-semibold tracking-tight text-slate-900">Monitor not found</h1>
          <p className="mt-1 max-w-sm text-sm text-slate-500">
            This monitor does not exist or you do not have access to it.
          </p>
          <Link className="btn btn-primary mt-6" to="/">
            Back to dashboard
          </Link>
        </section>
      </main>
    );
  }

  if (monitorError && !monitor) {
    return (
      <main className={pageClass}>
        <ErrorMessage message={monitorError} onRetry={fetchAll} />
      </main>
    );
  }

  return (
    <main className={pageClass}>
      <div className="card p-5 sm:p-6">
        <Link
          className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          to="/"
        >
          &lt; Back
        </Link>

        <div className="mt-2 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words text-slate-900">
                {monitor.name}
              </h1>
              <StatusBadge status={monitor.currentStatus} isActive={monitor.isActive} />
            </div>
            <p className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500">
              <span className="max-w-full truncate font-mono text-slate-600" title={monitor.url}>
                {monitor.url}
              </span>
              <span aria-hidden="true" className="text-slate-300">&middot;</span>
              <span className="tabular-nums">every {monitor.intervalMinutes} min</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleCheckNow}
              disabled={checking}
            >
              {checking && (
                <span
                  className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
                  aria-hidden="true"
                />
              )}
              {checking ? 'Checking...' : 'Check now'}
            </button>
            <div className="flex items-center gap-2">
              <button
                ref={editButtonRef}
                type="button"
                className="btn btn-secondary"
                onClick={openEditModal}
              >
                Edit
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleToggle}
                disabled={toggling}
              >
                {monitor.isActive ? 'Pause' : 'Resume'}
              </button>
            </div>
            <span className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" aria-hidden="true" />
            <button
              ref={deleteButtonRef}
              type="button"
              className="btn btn-danger"
              onClick={() => setShowDelete(true)}
            >
              Delete
            </button>
          </div>
        </div>
      </div>

      {actionError && (
        <div className="alert alert-error" role="alert">
          {actionError}
        </div>
      )}

      {refreshError && (
        <div>
          <div className="refresh-banner" role="alert">
            <span className="size-1.5 animate-pulse rounded-full bg-amber-500" aria-hidden="true" />
            {refreshError}
          </div>
        </div>
      )}

      {statsError ? (
        <ErrorMessage message={statsError} />
      ) : (
        <StatsPanel stats={stats} />
      )}

      <section className="card min-w-0" aria-label="Response time chart">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
          <div>
            <p className="text-sm font-semibold text-slate-900">Response time</p>
            <p className="text-xs text-slate-500">Latency per check; red dots mark failed checks.</p>
          </div>
          <RangeSelector value={range} onChange={handleRangeChange} />
        </div>
        <div className="p-3 sm:p-5">
          {chartError ? (
            <ErrorMessage message={chartError} onRetry={fetchAll} />
          ) : (
            <LatencyChart points={chart.points} range={range} />
          )}
        </div>
      </section>

      <section className="card min-w-0 overflow-hidden" aria-labelledby="recent-checks-heading">
        <div className="flex items-center justify-between gap-3 px-5 py-4">
          <h2 id="recent-checks-heading" className="text-sm font-semibold text-slate-900">
            Recent checks
          </h2>
          {typeof checks.total === 'number' && checks.total > 0 && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 tabular-nums">
              {checks.total} total
            </span>
          )}
        </div>
        {checksError ? (
          <div className="px-5 pb-5">
            <ErrorMessage message={checksError} />
          </div>
        ) : (
          <RecentChecksTable
            items={checks.items}
            page={checks.page}
            totalPages={checks.totalPages}
            onPage={setPage}
          />
        )}
      </section>

      {showEdit && (
        <Modal title="Edit monitor" onClose={closeEditModal} returnFocusRef={editButtonRef}>
          <MonitorForm
            initial={{
              name: monitor.name,
              url: monitor.url,
              intervalMinutes: monitor.intervalMinutes,
            }}
            onSubmit={handleSaveEdit}
            onCancel={closeEditModal}
            submitting={savingEdit}
            serverError={editServerError}
            serverFieldErrors={editFieldErrors}
          />
        </Modal>
      )}

      {showDelete && (
        <ConfirmDialog
          title="Delete monitor"
          message="Delete monitor and its history? This cannot be undone."
          confirmLabel="Delete"
          onConfirm={handleConfirmDelete}
          onCancel={() => !deleting && setShowDelete(false)}
          loading={deleting}
          returnFocusRef={deleteButtonRef}
        />
      )}
    </main>
  );
}
