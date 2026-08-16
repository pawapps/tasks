import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { User } from './models/User';
import { Token } from './models/Token';
import { Subscription } from './models/Subscription';
import { getVapidPublicKey, sendPushNotification } from './utils/webpush';
import { sendMail } from './utils/mailer';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { Task } from './models/Task';
import { Board } from './models/Board';
import { FriendRequest } from './models/FriendRequest';
import mongoose from 'mongoose';

const app = express();

const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:5173';
app.use(express.json());
app.use(cookieParser());
app.use(cors({ origin: FRONTEND, credentials: true }));

function authMiddleware(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = (req as any).cookies?.token || req.cookies?.token;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'dev_secret') as any;
    (req as any).userId = payload.id;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
}

function idOf(ref: any){
  if (!ref) return '';
  if (typeof ref === 'string') return ref;
  if (ref._id) return ref._id.toString();
  try { return ref.toString(); } catch (err) { return ''; }
}

function getBoardAccess(userId: string, board: any){
  const isOwner = idOf(board.owner) === userId;
  let sharedEntry: any = null;
  if (board.shared && Array.isArray(board.shared)){
    for (const s of board.shared){
      if (idOf(s.user) === userId){ sharedEntry = s; break }
    }
  }
  return { isOwner, sharedEntry };
}

app.get('/health', (_req, res) => res.json({ ok: true }));

app.post('/auth/signup', async (req, res) => {
  const { email, password, name } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Missing email or password' });
  const existing = await User.findOne({ email });
  if (existing) return res.status(409).json({ error: 'Email already registered' });
  const hash = await bcrypt.hash(password, 10);
  const user = await User.create({ email, name, passwordHash: hash });
  try {
    const verifyToken = uuidv4();
    await Token.create({ userId: user._id, token: verifyToken, type: 'verify', expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24) });
    const frontend = process.env.FRONTEND_URL || 'http://localhost:5173';
    const url = `${frontend}/auth/verify?token=${verifyToken}`;
    await sendMail(user.email, 'Verify your Task Tracker account', `Click to verify: ${url}`, `<p>Click to verify: <a href="${url}">${url}</a></p>`);
  } catch (err) {
    console.error('Failed to send verification email', err);
  }
  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET || 'dev_secret', { expiresIn: '7d' });
  res.cookie('token', token, { httpOnly: true, secure: false, sameSite: 'lax' });
  return res.status(201).json({ id: user._id, email: user.email, name: user.name });
});

app.post('/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Missing email or password' });
  const user = await User.findOne({ email });
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET || 'dev_secret', { expiresIn: '7d' });
  res.cookie('token', token, { httpOnly: true, secure: false, sameSite: 'lax' });
  return res.json({ id: user._id, email: user.email, name: user.name });
});

app.get('/auth/me', async (req, res) => {
  const token = (req as any).cookies?.token || req.cookies?.token;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'dev_secret') as any;
    const user = await User.findById(payload.id).select('email name avatar');
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    return res.json({ id: payload.id, email: user.email, name: (user as any).name, avatar: (user as any).avatar });
  } catch (err) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
});

app.put('/auth/me', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const { name, currentPassword, newPassword } = req.body;
  const user = await User.findById(userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (name !== undefined) user.name = name;
  if (req.body.avatar !== undefined) user.avatar = req.body.avatar;
  if (newPassword !== undefined) {
    if (!currentPassword) return res.status(400).json({ error: 'Missing current password' });
    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Invalid current password' });
    user.passwordHash = await bcrypt.hash(newPassword, 10);
  }
  await user.save();
  return res.json({ ok: true, email: user.email, name: (user as any).name });
});

app.get('/auth/verify', async (req, res) => {
  const { token } = req.query as { token?: string };
  if (!token) return res.status(400).json({ error: 'Missing token' });
  const record = await Token.findOne({ token, type: 'verify' });
  if (!record) return res.status(400).json({ error: 'Invalid or expired token' });
  if (record.expiresAt < new Date()) {
    await record.deleteOne();
    return res.status(400).json({ error: 'Token expired' });
  }
  const user = await User.findById(record.userId);
  if (!user) return res.status(400).json({ error: 'User not found' });
  user.isVerified = true;
  await user.save();
  await record.deleteOne();
  return res.json({ ok: true });
});

// Push endpoints
app.get('/push/vapidPublicKey', (_req, res) => {
  return res.json({ publicKey: getVapidPublicKey() });
});

// Completed tasks grouped by completion date (server-side grouping for large boards)
app.get('/boards/:boardId/completed', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const { boardId } = req.params;
  const board = await Board.findById(boardId);
  if (!board) return res.status(404).json({ error: 'Board not found' });
  const access = getBoardAccess(userId, board);
  if (!access.isOwner && !access.sharedEntry) return res.status(403).json({ error: 'Forbidden' });
  const { since } = req.query as { since?: string };
  const match: any = { board: board._id, completed: true };
  if (since) {
    const s = new Date(String(since));
    if (!isNaN(s.getTime())) match.completedAt = { $gte: s };
  }

  const pipeline: any[] = [
    { $match: match },
    { $lookup: { from: 'users', localField: 'owner', foreignField: '_id', as: 'owner' } },
    { $unwind: '$owner' },
    { $lookup: { from: 'users', localField: 'assignedTo', foreignField: '_id', as: 'assignedTo' } },
    { $addFields: { year: { $dateToString: { format: '%Y', date: '$completedAt' } }, month: { $dateToString: { format: '%m', date: '$completedAt' } }, day: { $dateToString: { format: '%d', date: '$completedAt' } } } },
    { $sort: { completedAt: -1 } },
    { $project: { _id: 1, title: 1, description: 1, dueDate: 1, completedAt: 1, priority: 1, year: 1, month: 1, day: 1, owner: { _id: '$owner._id', name: '$owner.name', email: '$owner.email', avatar: '$owner.avatar' }, assignedTo: { $map: { input: '$assignedTo', as: 'u', in: { _id: '$$u._id', name: '$$u.name', email: '$$u.email', avatar: '$$u.avatar' } } } } }
  ];

  const items = await Task.aggregate(pipeline);

  const yearsMap: Record<string, any> = {};
  items.forEach((it: any) => {
    const y = it.year || new Date(it.completedAt).getFullYear().toString();
    const m = it.month || (new Date(it.completedAt).getMonth() + 1).toString().padStart(2, '0');
    const d = it.day || new Date(it.completedAt).getDate().toString().padStart(2, '0');
    yearsMap[y] = yearsMap[y] || { year: y, months: {} };
    yearsMap[y].months[m] = yearsMap[y].months[m] || { month: m, days: {} };
    yearsMap[y].months[m].days[d] = yearsMap[y].months[m].days[d] || { day: d, date: `${y}-${m}-${d}`, tasks: [] };
    yearsMap[y].months[m].days[d].tasks.push(it);
  });

  const years = Object.keys(yearsMap).sort((a,b) => parseInt(b) - parseInt(a)).map(y => {
    const monthsObj = yearsMap[y].months;
    const months = Object.keys(monthsObj).sort((a,b) => parseInt(b) - parseInt(a)).map(m => {
      const daysObj = monthsObj[m].days;
      const days = Object.keys(daysObj).sort((a,b) => parseInt(b) - parseInt(a)).map(d => daysObj[d]);
      const monthName = new Date(parseInt(y), parseInt(m) - 1, 1).toLocaleString(undefined, { month: 'long' });
      return { month: m, monthName, days, total: days.reduce((s:any,dd:any) => s + dd.tasks.length, 0) };
    });
    return { year: y, months, total: months.reduce((s:any,m:any) => s + m.total, 0) };
  });

  return res.json({ years });
});

app.post('/push/subscribe', async (req, res) => {
  const sub = req.body;
  if (!sub) return res.status(400).json({ error: 'Missing subscription' });
  try {
    await Subscription.create({ subscription: sub });
    return res.json({ ok: true });
  } catch (err) {
    console.error('Failed to save subscription', err);
    return res.status(500).json({ error: 'Failed to save' });
  }
});

app.post('/push/sendTest', async (req, res) => {
  const { message } = req.body || { message: 'Test notification' };
  const subs = await Subscription.find().limit(20);
  try {
    await Promise.all(subs.map(s => sendPushNotification((s as any).subscription, { title: 'Task Tracker', body: message })));
    return res.json({ ok: true, sent: subs.length });
  } catch (err) {
    console.error('Failed to send push', err);
    return res.status(500).json({ error: 'send failed' });
  }
});

// Friend invites
app.post('/friends/invite', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Missing email' });
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });
  const token = uuidv4();
  const fr = await FriendRequest.create({ requester: userId, recipientEmail: email, token, status: 'pending' });
  try {
    const frontend = process.env.FRONTEND_URL || 'http://localhost:5173';
    const url = `${frontend}/friends/confirm?token=${token}`;
    const requester = await User.findById(userId).select('name email');
    const requesterName = requester?.name || 'A user';
    const requesterEmail = requester?.email || '';
    const subject = `${requesterName} invited you to be friends on Task Tracker`;
    const text = `${requesterName} <${requesterEmail}> has invited you to be friends on Task Tracker. Confirm here: ${url}`;
    const html = `<p><strong>${requesterName}</strong> &lt;${requesterEmail}&gt; has invited you to be friends on Task Tracker.</p><p>Click to confirm: <a href="${url}">${url}</a></p>`;
    await sendMail(email, subject, text, html);
    return res.status(201).json({ id: fr._id, status: fr.status });
  } catch (err: any) {
    console.error('Failed to send friend invite', err);
    // still create the request but inform client that email failed (dev SMTP may be unavailable)
    return res.status(201).json({ id: fr._id, status: fr.status, warn: 'email_failed', message: err?.message });
  }
});

app.post('/friends/confirm', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const { token } = req.body;
  if (!token) return res.status(400).json({ error: 'Missing token' });
  const fr = await FriendRequest.findOne({ token });
  if (!fr) return res.status(404).json({ error: 'Not found' });
  if (fr.status !== 'pending') return res.status(400).json({ error: 'Invalid status' });
  const user = await User.findById(userId).select('email');
  if (!user) return res.status(401).json({ error: 'Unauthorized' });
  if (user.email !== fr.recipientEmail) return res.status(403).json({ error: 'Email mismatch' });
  fr.recipient = userId;
  fr.status = 'accepted';
  await fr.save();
  // add to both users' friend lists
  await User.updateOne({ _id: fr.requester }, { $addToSet: { friends: fr.recipient } });
  await User.updateOne({ _id: fr.recipient }, { $addToSet: { friends: fr.requester } });
  return res.json({ ok: true });
});

// list friends and requests
app.get('/friends', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const user = await User.findById(userId).populate('friends', 'name email avatar');
  const outgoing = await FriendRequest.find({ requester: userId, status: 'pending' }).select('recipientEmail createdAt');
  const incoming = await FriendRequest.find({ recipientEmail: user?.email, status: 'pending' }).select('requester token createdAt').populate('requester', 'name email avatar');
  return res.json({ friends: user?.friends || [], outgoing, incoming });
});

// cancel pending request
app.delete('/friends/requests/:id', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const fr = await FriendRequest.findById(req.params.id);
  if (!fr) return res.status(404).json({ error: 'Not found' });
  // only requester or recipient email owner can cancel
  const user = await User.findById(userId).select('email');
  if (idOf(fr.requester) !== userId && user?.email !== fr.recipientEmail) return res.status(403).json({ error: 'Forbidden' });
  fr.status = 'cancelled';
  await fr.save();
  return res.json({ ok: true });
});

// remove friendship
app.delete('/friends/:friendId', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const fid = req.params.friendId;
  await User.updateOne({ _id: userId }, { $pull: { friends: fid } });
  await User.updateOne({ _id: fid }, { $pull: { friends: userId } });
  return res.json({ ok: true });
});

// Boards CRUD
app.get('/boards', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const boards = await Board.find({ $or: [{ owner: userId }, { 'shared.user': userId }] }).sort({ createdAt: -1 }).populate('owner', 'name email avatar').populate('shared.user', 'name email avatar');
  return res.json(boards.map(b => ({ ...b.toObject(), owner: b.owner ? { id: (b as any).owner._id, name: (b as any).owner.name, email: (b as any).owner.email, avatar: (b as any).owner.avatar } : null, shared: (b as any).shared } )));
});

app.post('/boards', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const { title, description, color } = req.body;
  if (!title) return res.status(400).json({ error: 'Missing title' });
  const shared = Array.isArray(req.body.shared) ? req.body.shared.map((s: any) => ({ user: s.user, admin: !!s.admin, canAddTasks: s.canAddTasks !== undefined ? !!s.canAddTasks : true })) : [];
  const board = await Board.create({ title, description, color, owner: userId, shared });
  const populated = await Board.findById(board._id).populate('owner', 'name email avatar').populate('shared.user', 'name email avatar');
  return res.status(201).json(populated);
});

// Per-board stats: active task count, next due date — must be before /boards/:id
app.get('/boards/stats', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const boards = await Board.find({ $or: [{ owner: userId }, { 'shared.user': userId }] }).select('_id');
  const boardIds = boards.map((b: any) => b._id);
  const stats = await Task.aggregate([
    { $match: { board: { $in: boardIds }, completed: false } },
    { $sort: { dueDate: 1 } },
    { $group: {
      _id: '$board',
      activeCount: { $sum: 1 },
      nextDue: { $first: '$dueDate' }
    }}
  ]);
  const map: Record<string, any> = {};
  for (const s of stats) map[s._id.toString()] = { activeCount: s.activeCount, nextDue: s.nextDue };
  return res.json(map);
});

app.get('/boards/:id', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const board = await Board.findById(req.params.id).populate('owner', 'name email avatar').populate('shared.user', 'name email avatar');
  if (!board) return res.status(404).json({ error: 'Not found' });
  let access = getBoardAccess(userId, board);
  if (!access.isOwner && !access.sharedEntry){
    const sharedMatch = await Board.findOne({ _id: board._id, 'shared.user': userId });
    if (sharedMatch) access = getBoardAccess(userId, sharedMatch);
  }
  if (!access.isOwner && !access.sharedEntry) return res.status(403).json({ error: 'Forbidden' });
  return res.json(board);
});

// Tasks for a board
app.get('/boards/:id/tasks', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const board = await Board.findById(req.params.id);
  if (!board) return res.status(404).json({ error: 'Board not found' });
  const access = getBoardAccess(userId, board);
  if (!access.isOwner && !access.sharedEntry) return res.status(403).json({ error: 'Forbidden' });
  const tasks = await Task.find({ board: board._id }).sort({ createdAt: -1 }).populate('owner', 'name email avatar').populate('assignedTo', 'name email avatar');
  return res.json(tasks);
});

app.put('/boards/:id', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const board = await Board.findById(req.params.id);
  if (!board) return res.status(404).json({ error: 'Not found' });
  let access = getBoardAccess(userId, board);
  // if shared wasn't populated or didn't match, also check DB directly for a shared entry
  if (!access.isOwner && !access.sharedEntry){
    const sharedMatch = await Board.findOne({ _id: board._id, 'shared.user': userId });
    if (sharedMatch) access = getBoardAccess(userId, sharedMatch);
  }
  // allow edit if owner or admin
  if (!access.isOwner && !(access.sharedEntry && access.sharedEntry.admin)) return res.status(403).json({ error: 'Forbidden' });
  const { title, description, color } = req.body;
  if (title !== undefined) board.title = title;
  if (description !== undefined) board.description = description;
  if (color !== undefined) board.color = color;
  if (req.body.shared !== undefined && access.isOwner){
    board.shared = Array.isArray(req.body.shared) ? req.body.shared.map((s: any) => ({ user: s.user, admin: !!s.admin, canAddTasks: s.canAddTasks !== undefined ? !!s.canAddTasks : true })) : [];
  }
  await board.save();
  return res.json(board);
});

app.delete('/boards/:id', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const board = await Board.findById(req.params.id);
  if (!board) return res.status(404).json({ error: 'Not found' });
  if (idOf(board.owner) !== userId) return res.status(403).json({ error: 'Forbidden' });
  // unset board on related tasks
  await Task.updateMany({ board: board._id }, { $unset: { board: '' } });
  await board.deleteOne();
  return res.json({ ok: true });
});

app.post('/auth/request-reset', async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Missing email' });
  const user = await User.findOne({ email });
  if (!user) return res.status(200).json({ ok: true });
  try {
    const resetToken = uuidv4();
    await Token.create({ userId: user._id, token: resetToken, type: 'reset', expiresAt: new Date(Date.now() + 1000 * 60 * 60) });
    const frontend = process.env.FRONTEND_URL || 'http://localhost:5173';
    const url = `${frontend}/auth/reset?token=${resetToken}`;
    await sendMail(user.email, 'Reset your Task Tracker password', `Reset here: ${url}`, `<p>Reset here: <a href="${url}">${url}</a></p>`);
  } catch (err) {
    console.error('Failed to send reset email', err);
  }
  return res.json({ ok: true });
});

app.post('/auth/reset', async (req, res) => {
  const { token, password } = req.body;
  if (!token || !password) return res.status(400).json({ error: 'Missing token or password' });
  const record = await Token.findOne({ token, type: 'reset' });
  if (!record) return res.status(400).json({ error: 'Invalid or expired token' });
  if (record.expiresAt < new Date()) {
    await record.deleteOne();
    return res.status(400).json({ error: 'Token expired' });
  }
  const user = await User.findById(record.userId);
  if (!user) return res.status(400).json({ error: 'User not found' });
  user.passwordHash = await bcrypt.hash(password, 10);
  await user.save();
  await record.deleteOne();
  return res.json({ ok: true });
});

app.post('/auth/logout', (_req, res) => {
  res.clearCookie('token');
  return res.json({ ok: true });
});

// Board-scoped Tasks CRUD
app.post('/boards/:id/tasks', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const board = await Board.findById(req.params.id).populate('shared.user', 'name email avatar');
  if (!board) return res.status(404).json({ error: 'Board not found' });
  const access = getBoardAccess(userId, board);
  if (!access.isOwner && !(access.sharedEntry && access.sharedEntry.canAddTasks)) return res.status(403).json({ error: 'Forbidden' });
  const { title, description, dueDate, priority } = req.body;
  if (!title) return res.status(400).json({ error: 'Missing title' });
  // handle assignment: default to creator
  const assignedTo = Array.isArray(req.body.assignedTo) && req.body.assignedTo.length ? req.body.assignedTo : [userId];
  // validate assignees have access to board
  const validAssignees: string[] = [];
  for (const a of assignedTo){
    const aId = idOf(a);
    if (!aId) continue;
    if (idOf(board.owner) === aId) validAssignees.push(aId);
    else if (board.shared && board.shared.find((s:any) => idOf(s.user) === aId)) validAssignees.push(aId);
  }
  const task = await Task.create({ title, description, dueDate: dueDate ? new Date(dueDate) : undefined, priority: priority || 'medium', owner: userId, board: board._id, assignedTo: validAssignees });
  const owner = await User.findById(userId).select('name email avatar');
  await task.populate('assignedTo', 'name email avatar');
  return res.status(201).json({ ...task.toObject(), owner: owner ? { id: owner._id, name: owner.name, email: owner.email, avatar: owner.avatar } : null });
});

app.get('/boards/:boardId/tasks/:taskId', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const { boardId, taskId } = req.params;
  const board = await Board.findById(boardId).populate('shared.user', 'name email avatar');
  if (!board) return res.status(404).json({ error: 'Board not found' });
  const access = getBoardAccess(userId, board);
  if (!access.isOwner && !access.sharedEntry) return res.status(403).json({ error: 'Forbidden' });
  const task = await Task.findById(taskId).populate('owner', 'name email avatar').populate('assignedTo', 'name email avatar');
  if (!task) return res.status(404).json({ error: 'Task not found' });
  if (!task.board || task.board.toString() !== boardId) return res.status(400).json({ error: 'Task does not belong to board' });
  return res.json(task);
});

app.get('/boards/:boardId/tasks/:taskId/details', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const { boardId, taskId } = req.params;
  const board = await Board.findById(boardId);
  if (!board) return res.status(404).json({ error: 'Board not found' });
  const access = getBoardAccess(userId, board);
  if (!access.isOwner && !access.sharedEntry) return res.status(403).json({ error: 'Forbidden' });
  const task = await Task.findById(taskId)
    .populate('owner', 'name email avatar')
    .populate('assignedTo', 'name email avatar')
    .populate('history.changedBy', 'name email avatar');
  if (!task) return res.status(404).json({ error: 'Task not found' });
  if (!task.board || task.board.toString() !== boardId) return res.status(400).json({ error: 'Task does not belong to board' });
  return res.json(task);
});

app.put('/boards/:boardId/tasks/:taskId', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const { boardId, taskId } = req.params;
  const board = await Board.findById(boardId);
  if (!board) return res.status(404).json({ error: 'Board not found' });
  const access = getBoardAccess(userId, board);
  const task = await Task.findById(taskId);
  if (!task) return res.status(404).json({ error: 'Not found' });
  // shared user with only canAddTasks can only edit tasks they created
  const isTaskOwner = idOf(task.owner) === userId;
  const isAssigned = ((task.assignedTo || []) as any[]).some((a: any) => idOf(a) === userId);
  const canEditAsNonOwner = access.isOwner || (access.sharedEntry && access.sharedEntry.admin);
  // assigned users may only toggle completed; full edits require owner/admin/task-creator
  if (!isTaskOwner && !canEditAsNonOwner && !isAssigned) return res.status(403).json({ error: 'Forbidden' });
  if (!isTaskOwner && !canEditAsNonOwner && isAssigned && Object.keys(req.body).some(k => k !== 'completed')) return res.status(403).json({ error: 'Forbidden' });
  if (!task.board || task.board.toString() !== boardId) return res.status(400).json({ error: 'Task does not belong to board' });
  const { title, description, dueDate, priority, completed } = req.body;
  const changed: Record<string, any> = {};
  if (title !== undefined && title !== task.title) { changed.title = { from: task.title, to: title }; task.title = title; }
  if (description !== undefined && description !== task.description) { changed.description = { from: task.description, to: description }; task.description = description; }
  if (dueDate !== undefined) { const nd = dueDate ? new Date(dueDate) : undefined; const od = task.dueDate?.toISOString(); if (nd?.toISOString() !== od) { changed.dueDate = { from: od || null, to: nd?.toISOString() || null }; } task.dueDate = nd; }
  if (priority !== undefined && priority !== task.priority) { changed.priority = { from: task.priority, to: priority }; task.priority = priority; }
  if (completed !== undefined && completed !== task.completed) {
    changed.completed = { from: task.completed, to: completed };
    task.completed = completed;
    if (completed) task.completedAt = new Date();
    else task.completedAt = undefined as any;
  }
  // assignedTo update: validate assignees have access
  if (req.body.assignedTo !== undefined){
    const assigned = Array.isArray(req.body.assignedTo) ? req.body.assignedTo : [];
    const valid: string[] = [];
    for (const a of assigned){
      const aId = idOf(a);
      if (!aId) continue;
      if (idOf(board.owner) === aId) valid.push(aId);
      else if (board.shared && board.shared.find((s:any) => idOf(s.user) === aId)) valid.push(aId);
    }
    const oldIds = ((task.assignedTo || []) as any[]).map((x:any) => idOf(x)).sort().join(',');
    const newIds = valid.slice().sort().join(',');
    if (oldIds !== newIds){
      const [oldUsers, newUsers] = await Promise.all([
        User.find({ _id: { $in: ((task.assignedTo || []) as any[]).map((x:any) => idOf(x)) } }).select('name email avatar'),
        User.find({ _id: { $in: valid } }).select('name email avatar')
      ]);
      changed.assignedTo = {
        from: oldUsers.map((u:any) => ({ id: u._id.toString(), name: u.name, email: u.email, avatar: u.avatar })),
        to:   newUsers.map((u:any) => ({ id: u._id.toString(), name: u.name, email: u.email, avatar: u.avatar }))
      };
    }
    task.assignedTo = valid;
  }
  if (Object.keys(changed).length > 0){
    (task as any).history.push({ changedAt: new Date(), changedBy: userId, changes: changed });
  }
  await task.save();
  await task.populate('owner', 'name email avatar');
  await task.populate('assignedTo', 'name email avatar');
  return res.json(task);
});

app.delete('/boards/:boardId/tasks/:taskId', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const { boardId, taskId } = req.params;
  const board = await Board.findById(boardId);
  if (!board) return res.status(404).json({ error: 'Board not found' });
  const access = getBoardAccess(userId, board);
  const task = await Task.findById(taskId);
  if (!task) return res.status(404).json({ error: 'Not found' });
  const isTaskOwner = idOf(task.owner) === userId;
  const canDeleteAsNonOwner = access.isOwner || (access.sharedEntry && access.sharedEntry.admin);
  if (!isTaskOwner && !canDeleteAsNonOwner) return res.status(403).json({ error: 'Forbidden' });
  if (!task.board || task.board.toString() !== boardId) return res.status(400).json({ error: 'Task does not belong to board' });
  await task.deleteOne();
  return res.json({ ok: true });
});

// Urgent tasks across all boards the user can access: overdue + high priority + due within 7 days
app.get('/tasks/urgent', authMiddleware, async (req, res) => {
  const userId = (req as any).userId;
  const accessibleBoards = await Board.find({ $or: [{ owner: userId }, { 'shared.user': userId }] }).select('_id title color');
  const boardIds = accessibleBoards.map((b: any) => b._id);
  const now = new Date();
  const week = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const tasks = await Task.find({
    board: { $in: boardIds },
    completed: false,
    $or: [{ priority: 'high' }, { dueDate: { $lte: week } }]
  })
    .populate('owner', 'name email avatar')
    .populate('assignedTo', 'name email avatar')
    .populate('board', 'title color')
    .sort({ dueDate: 1, priority: -1 })
    .limit(20);
  return res.json(tasks);
});

export default app;

