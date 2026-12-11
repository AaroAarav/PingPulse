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

  if (loading) {
    return (
      <main className="page">
        <Spinner label="Loading monitor..." />
      </main>
    );
  }

  if (notFound) {
    return (
      <main className="page">
        <section className="empty-state">
          <h1>Monitor not found</h1>
          <p>This monitor does not exist or you do not have access to it.</p>
          <Link className="btn btn-primary" to="/">
            Back to dashboard
          </Link>
        </section>
      </main>
    );
  }

  if (monitorError && !monitor) {
    return (
      <main className="page">
        <ErrorMessage message={monitorError} onRetry={fetchAll} />
      </main>
    );
  }

  return (
    <main className="page">
      <div className="detail-header">
        <div className="detail-title-group">
          <Link className="back-link" to="/">
            &lt; Back
          </Link>
          <div className="detail-heading-row">
            <h1>{monitor.name}</h1>
            <StatusBadge status={monitor.currentStatus} isActive={monitor.isActive} />
          </div>
          <p className="detail-subtitle">
            <span>{monitor.url}</span>
            <span className="detail-interval">every {monitor.intervalMinutes} min</span>
          </p>
        </div>

        <div className="detail-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleCheckNow}
            disabled={checking}
          >
            {checking ? 'Checking...' : 'Check now'}
          </button>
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

      {actionError && (
        <div className="alert alert-error detail-alert" role="alert">
          {actionError}
        </div>
      )}

      <div className="dashboard-toolbar">
        <RangeSelector value={range} onChange={handleRangeChange} />
        {refreshError && (
          <div className="refresh-banner" role="alert">
            {refreshError}
          </div>
        )}
      </div>

      <section className="panel" aria-label="Response time chart">
        {chartError ? (
          <ErrorMessage message={chartError} onRetry={fetchAll} />
        ) : (
          <LatencyChart points={chart.points} range={range} />
        )}
      </section>

      {statsError ? (
        <div className="detail-alert">
          <ErrorMessage message={statsError} />
        </div>
      ) : (
        <StatsPanel stats={stats} />
      )}

      <section className="panel" aria-labelledby="recent-checks-heading">
        <h2 id="recent-checks-heading" className="panel-title">
          Recent checks
        </h2>
        {checksError ? (
          <ErrorMessage message={checksError} />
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
