import * as monitorService from '../services/monitor.service.js';
import asyncHandler from '../utils/asyncHandler.js';

export const create = asyncHandler(async (req, res) => {
  const monitor = await monitorService.createMonitor(req.user.id, {
    name: req.body.name,
    url: req.body.url,
    intervalMinutes: req.body.intervalMinutes,
  });

  return res.status(201).json({ data: { monitor } });
});

export const list = asyncHandler(async (req, res) => {
  const result = await monitorService.listMonitors(req.user.id, {
    status: req.query.status,
  });

  return res.status(200).json({ data: result });
});

export const getById = asyncHandler(async (req, res) => {
  const monitor = await monitorService.getMonitor(req.params.id, req.user.id);

  return res.status(200).json({ data: { monitor } });
});

export const update = asyncHandler(async (req, res) => {
  const monitor = await monitorService.updateMonitor(req.params.id, req.user.id, {
    name: req.body.name,
    url: req.body.url,
    intervalMinutes: req.body.intervalMinutes,
  });

  return res.status(200).json({ data: { monitor } });
});

export const remove = asyncHandler(async (req, res) => {
  await monitorService.deleteMonitor(req.params.id, req.user.id);

  return res.status(204).send();
});

export const toggle = asyncHandler(async (req, res) => {
  const monitor = await monitorService.toggleMonitor(req.params.id, req.user.id);

  return res.status(200).json({ data: { monitor } });
});

export const checkNow = asyncHandler(async (req, res) => {
  const { result, monitor } = await monitorService.manualCheck(req.params.id, req.user.id);

  return res.status(200).json({ data: { result, monitor } });
});

export const getStats = asyncHandler(async (req, res) => {
  const range = req.query.range || '24h';
  const stats = await monitorService.getMonitorStats(req.params.id, req.user.id, { range });

  return res.status(200).json({ data: stats });
});

export const getResults = asyncHandler(async (req, res) => {
  const range = req.query.range || '24h';
  const view = req.query.view || 'chart';
  const page = req.query.page ? Number(req.query.page) : 1;
  const limit = req.query.limit ? Number(req.query.limit) : 20;

  const results = await monitorService.getMonitorResults(req.params.id, req.user.id, {
    range,
    view,
    page,
    limit,
  });

  return res.status(200).json({ data: results });
});
