const express = require('express');
const cors = require('cors');
const multer = require('multer');
require('dotenv').config();

const { getClient } = require('../src/jiraClient');
const {
  createIssueInSprint,
  createIssueForEachAssignee,
  getActiveSprint,
  searchAssignableUsers,
  getEpics,
  updateIssueEpic,
  updateIssueAssignee,
  updateIssueDueDate,
  updateIssueSummary,
} = require('../src/createIssueInSprint');
const { getSprintReport, listSprintIssues } = require('../src/sprintReport');
const { getTransitions, transitionIssue, getCommonTransitions, bulkTransition } = require('../src/issueWorkflow');
const { listWorklogs, addWorklog, updateWorklog, deleteWorklog } = require('../src/worklog');
const { listSprints, moveIssuesToSprint } = require('../src/sprints');
const { listComments, addComment, deleteComment } = require('../src/comments');
const { listBacklogIssues, moveIssuesToBacklog } = require('../src/backlog');
const { uploadAttachment, getAttachmentContent } = require('../src/attachments');
const { listTeamMeetings, saveTeamMeetings } = require('../src/meetings');
const { updateOriginalEstimate } = require('../src/estimate');
const { getIssueDescription, updateDescription } = require('../src/description');
const { getIssueDetail } = require('../src/issueDetail');
const { getIssueTimer, logTimerTime } = require('../src/timer');
const { updateIssuePriority, updateIssueLabels } = require('../src/issueFields');

const app = express();
const PORT = process.env.SERVER_PORT || 4000;
const PROJECT_KEY = process.env.JIRA_PROJECT_KEY;
const BOARD_ID = process.env.JIRA_BOARD_ID || '2';

app.use(cors());
app.use(express.json({ limit: '10mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

app.get('/api/health', async (_req, res) => {
  try {
    const client = await getClient();
    const { data } = await client.get(`/rest/api/3/project/${encodeURIComponent(PROJECT_KEY)}`);
    res.json({ ok: true, project: { key: data.key, name: data.name } });
  } catch (error) {
    res.status(error.response?.status || 500).json({ ok: false, error: error.message });
  }
});

app.get('/api/me', async (_req, res) => {
  try {
    const client = await getClient();
    const { data } = await client.get('/rest/api/3/myself');
    res.json({ accountId: data.accountId, displayName: data.displayName });
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.get('/api/sprints', async (_req, res) => {
  try {
    const sprints = await listSprints(BOARD_ID);
    res.json(sprints);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.get('/api/sprint/active', async (_req, res) => {
  try {
    const client = await getClient();
    const sprint = await getActiveSprint(client, BOARD_ID);
    res.json(sprint);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.get('/api/users/assignable', async (req, res) => {
  try {
    const client = await getClient();
    const users = await searchAssignableUsers(client, PROJECT_KEY, req.query.query || '');
    res.json(users);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.get('/api/epics', async (_req, res) => {
  try {
    const client = await getClient();
    const epics = await getEpics(client, PROJECT_KEY);
    res.json(epics);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.get('/api/report/sprint', async (req, res) => {
  try {
    const report = await getSprintReport({
      sprintId: req.query.sprintId,
      boardId: BOARD_ID,
      epicKey: req.query.epicKey || undefined,
      assigneeAccountId: req.query.assigneeAccountId || undefined,
    });
    res.json(report);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.get('/api/sprint/issues', async (req, res) => {
  try {
    const { sprint, issues } = await listSprintIssues({ sprintId: req.query.sprintId, boardId: BOARD_ID });
    res.json({ sprint, issues });
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.get('/api/backlog', async (_req, res) => {
  try {
    const issues = await listBacklogIssues(BOARD_ID);
    res.json({ issues });
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.post('/api/backlog/issues', async (req, res) => {
  const { issueKeys, comment } = req.body;
  if (!Array.isArray(issueKeys) || issueKeys.length === 0) {
    return res.status(400).json({ error: 'issueKeys debe ser un arreglo no vacío.' });
  }
  // Regla sprint 112: quien baja una tarea al backlog deja el comentario ese mismo
  // momento (por qué sale, cuándo se retoma y nueva fecha estimada) y con la
  // autorización de Alexander.
  if (!comment || !comment.trim()) {
    return res.status(400).json({ error: 'Falta el comentario: por qué sale, cuándo se retoma y nueva fecha estimada (con autorización de Alexander).' });
  }
  try {
    for (const key of issueKeys) {
      await addComment(key, { text: comment.trim() });
    }
    await moveIssuesToBacklog(issueKeys);
    res.status(204).end();
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.get('/api/issues/:key/transitions', async (req, res) => {
  try {
    const transitions = await getTransitions(req.params.key);
    res.json(transitions);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.post('/api/issues/:key/transitions', async (req, res) => {
  const { transitionId } = req.body;
  if (!transitionId) {
    return res.status(400).json({ error: 'transitionId es obligatorio.' });
  }
  try {
    await transitionIssue(req.params.key, transitionId);
    res.status(204).end();
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.put('/api/issues/:key/epic', async (req, res) => {
  const { epicKey } = req.body;
  try {
    await updateIssueEpic(req.params.key, epicKey || null);
    res.status(204).end();
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.put('/api/issues/:key/assignee', async (req, res) => {
  const { accountId } = req.body;
  try {
    await updateIssueAssignee(req.params.key, accountId || null);
    res.status(204).end();
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.put('/api/issues/:key/duedate', async (req, res) => {
  const { dueDate } = req.body;
  try {
    await updateIssueDueDate(req.params.key, dueDate || null);
    res.status(204).end();
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.put('/api/issues/:key/estimate', async (req, res) => {
  const { originalEstimate } = req.body;
  if (!originalEstimate) {
    return res.status(400).json({ error: 'originalEstimate es obligatorio (ej: 4h, 1d 4h, 30m).' });
  }
  try {
    const result = await updateOriginalEstimate(req.params.key, originalEstimate);
    res.json(result);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.put('/api/issues/:key/summary', async (req, res) => {
  const { summary } = req.body;
  try {
    await updateIssueSummary(req.params.key, summary);
    res.status(204).end();
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.post('/api/issues/bulk/common-transitions', async (req, res) => {
  const { issueKeys } = req.body;
  if (!Array.isArray(issueKeys) || issueKeys.length === 0) {
    return res.status(400).json({ error: 'issueKeys debe ser un arreglo no vacío.' });
  }
  try {
    const statusNames = await getCommonTransitions(issueKeys);
    res.json(statusNames);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.post('/api/issues/bulk/transition', async (req, res) => {
  const { issueKeys, statusName } = req.body;
  if (!Array.isArray(issueKeys) || issueKeys.length === 0 || !statusName) {
    return res.status(400).json({ error: 'issueKeys y statusName son obligatorios.' });
  }
  try {
    const results = await bulkTransition(issueKeys, statusName);
    res.json(results);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.post('/api/sprints/:sprintId/issues', async (req, res) => {
  const { issueKeys } = req.body;
  if (!Array.isArray(issueKeys) || issueKeys.length === 0) {
    return res.status(400).json({ error: 'issueKeys debe ser un arreglo no vacío.' });
  }
  try {
    await moveIssuesToSprint(req.params.sprintId, issueKeys);
    res.status(204).end();
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.get('/api/issues/:key/detail', async (req, res) => {
  try {
    res.json(await getIssueDetail(req.params.key));
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.get('/api/issues/:key/timer', async (req, res) => {
  try {
    res.json(await getIssueTimer(req.params.key));
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.post('/api/issues/:key/timer/log', async (req, res) => {
  try {
    res.status(201).json(await logTimerTime(req.params.key, req.body.seconds));
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.put('/api/issues/:key/priority', async (req, res) => {
  const { priorityId } = req.body;
  if (!priorityId) {
    return res.status(400).json({ error: 'priorityId es obligatorio.' });
  }
  try {
    await updateIssuePriority(req.params.key, priorityId);
    res.status(204).end();
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.put('/api/issues/:key/labels', async (req, res) => {
  const { labels } = req.body;
  // Jira no admite espacios dentro de una etiqueta.
  if (!Array.isArray(labels) || labels.some((l) => typeof l !== 'string' || !l || /\s/.test(l))) {
    return res.status(400).json({ error: 'labels debe ser una lista de etiquetas sin espacios.' });
  }
  try {
    await updateIssueLabels(req.params.key, labels);
    res.status(204).end();
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.get('/api/issues/:key/description', async (req, res) => {
  try {
    res.json(await getIssueDescription(req.params.key));
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.put('/api/issues/:key/description', async (req, res) => {
  const { adf, mode } = req.body;
  if (!adf) return res.status(400).json({ error: 'La descripción es obligatoria.' });
  try {
    await updateDescription(req.params.key, adf, mode === 'append' ? 'append' : 'replace');
    res.status(204).end();
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.get('/api/issues/:key/comments', async (req, res) => {
  try {
    const comments = await listComments(req.params.key);
    res.json(comments);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.post('/api/issues/:key/comments', async (req, res) => {
  const { text, adf } = req.body;
  if (!adf && (!text || !text.trim())) {
    return res.status(400).json({ error: 'El comentario no puede estar vacío.' });
  }
  try {
    const comment = await addComment(req.params.key, { text: text?.trim(), adf });
    res.status(201).json(comment);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.post('/api/issues/:key/attachments', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No se recibió ningún archivo.' });
  }
  try {
    const attachment = await uploadAttachment(req.params.key, {
      buffer: req.file.buffer,
      filename: req.file.originalname,
      mimetype: req.file.mimetype,
    });
    res.status(201).json(attachment);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.get('/api/attachments/:id/content', async (req, res) => {
  try {
    const { buffer, contentType } = await getAttachmentContent(req.params.id);
    res.set('Content-Type', contentType);
    res.set('Cache-Control', 'private, max-age=3600');
    res.send(buffer);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.delete('/api/issues/:key/comments/:commentId', async (req, res) => {
  try {
    await deleteComment(req.params.key, req.params.commentId);
    res.status(204).end();
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.get('/api/issues/:key/worklogs', async (req, res) => {
  try {
    const worklogs = await listWorklogs(req.params.key);
    res.json(worklogs);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.post('/api/issues/:key/worklogs', async (req, res) => {
  const { timeSpentSeconds } = req.body;
  if (!timeSpentSeconds || timeSpentSeconds <= 0) {
    return res.status(400).json({ error: 'timeSpentSeconds debe ser mayor a 0.' });
  }
  try {
    const worklog = await addWorklog(req.params.key, timeSpentSeconds);
    res.status(201).json(worklog);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.put('/api/issues/:key/worklogs/:worklogId', async (req, res) => {
  const { timeSpentSeconds } = req.body;
  if (!timeSpentSeconds || timeSpentSeconds <= 0) {
    return res.status(400).json({ error: 'timeSpentSeconds debe ser mayor a 0.' });
  }
  try {
    const worklog = await updateWorklog(req.params.key, req.params.worklogId, timeSpentSeconds);
    res.json(worklog);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.delete('/api/issues/:key/worklogs/:worklogId', async (req, res) => {
  try {
    await deleteWorklog(req.params.key, req.params.worklogId);
    res.status(204).end();
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.post('/api/issues', async (req, res) => {
  const { issueType, summary, description, sprintId, assigneeAccountId, epicKey, timeSpentSeconds, originalEstimate, dueDate, initialComment, status } = req.body;

  if (!summary) {
    return res.status(400).json({ error: 'El resumen es obligatorio.' });
  }

  try {
    const issue = await createIssueInSprint({
      project: PROJECT_KEY,
      issueType: issueType || 'Task',
      summary,
      description,
      sprint: sprintId,
      boardId: BOARD_ID,
      assigneeAccountId: assigneeAccountId || undefined,
      epicKey: epicKey || undefined,
      timeSpentSeconds: timeSpentSeconds || undefined,
      originalEstimate: originalEstimate || undefined,
      dueDate: dueDate || undefined,
      initialComment: initialComment || undefined,
      status: status || undefined,
    });
    res.status(201).json(issue);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.post('/api/issues/for-assignees', async (req, res) => {
  const { issueType, summary, description, sprintId, assigneeAccountIds, epicKey, timeSpentSeconds, originalEstimate, dueDate, initialComment, status } = req.body;

  if (!summary) {
    return res.status(400).json({ error: 'El resumen es obligatorio.' });
  }

  try {
    const results = await createIssueForEachAssignee({
      project: PROJECT_KEY,
      issueType: issueType || 'Task',
      summary,
      description,
      sprint: sprintId,
      boardId: BOARD_ID,
      assigneeAccountIds: Array.isArray(assigneeAccountIds) ? assigneeAccountIds : [],
      epicKey: epicKey || undefined,
      timeSpentSeconds: timeSpentSeconds || undefined,
      originalEstimate: originalEstimate || undefined,
      dueDate: dueDate || undefined,
      initialComment: initialComment || undefined,
      status: status || undefined,
    });
    res.status(201).json(results);
  } catch (error) {
    res.status(error.response?.status || 500).json({ error: error.message });
  }
});

app.get('/api/meetings/team', async (_req, res) => {
  try {
    const meetings = await listTeamMeetings();
    res.json(meetings);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/meetings/team', async (req, res) => {
  const { meetings } = req.body;
  if (!Array.isArray(meetings)) {
    return res.status(400).json({ error: 'meetings debe ser un arreglo.' });
  }
  try {
    const saved = await saveTeamMeetings(meetings);
    res.json(saved);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor API en http://localhost:${PORT}`);
});
