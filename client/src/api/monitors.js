import apiClient from './client.js';

export async function listMonitors(status) {
  const params = status && status !== 'all' ? { status } : undefined;
  const response = await apiClient.get('/monitors', { params });
  return response.data.data;
}

export async function getMonitor(id) {
  const response = await apiClient.get(`/monitors/${id}`);
  return response.data.data;
}

export async function createMonitor(payload) {
  const response = await apiClient.post('/monitors', payload);
  return response.data.data;
}

export async function updateMonitor(id, payload) {
  const response = await apiClient.put(`/monitors/${id}`, payload);
  return response.data.data;
}

export async function deleteMonitor(id) {
  await apiClient.delete(`/monitors/${id}`);
  return null;
}

export async function toggleMonitor(id) {
  const response = await apiClient.patch(`/monitors/${id}/toggle`);
  return response.data.data;
}

export async function getChart(id, range = '24h') {
  const response = await apiClient.get(`/monitors/${id}/results`, {
    params: { range, view: 'chart' },
  });
  return response.data.data;
}

export async function getChecks(id, range = '24h', page = 1, limit = 20) {
  const response = await apiClient.get(`/monitors/${id}/results`, {
    params: { range, view: 'list', page, limit },
  });
  return response.data.data;
}

export async function getStats(id, range = '24h') {
  const response = await apiClient.get(`/monitors/${id}/stats`, {
    params: { range },
  });
  return response.data.data;
}

export async function runCheck(id) {
  const response = await apiClient.post(`/monitors/${id}/check`);
  return response.data.data;
}
