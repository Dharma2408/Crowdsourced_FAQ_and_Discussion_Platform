const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');
const test = require('node:test');

process.env.JWT_SECRET = 'vote-notification-regression-secret';

const Admin = require('../models/Admin');
const Notification = require('../models/Notification');
const Question = require('../models/Question');
const User = require('../models/User');
const notificationsRouter = require('../routes/notifications');
const questionsRouter = require('../routes/questions');

const sharedId = '64b000000000000000000001';
const userId = '64b000000000000000000002';
const questionId = '64b000000000000000000003';
const replyId = '64b000000000000000000004';
const notificationId = '64b000000000000000000005';

function token(id, email) {
  return jwt.sign({ id, email }, process.env.JWT_SECRET, { expiresIn: '5m' });
}

function queryResult(value) {
  return {
    populate() { return this; },
    sort() { return this; },
    limit() { return this; },
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    }
  };
}

async function request(server, method, path, authToken, body) {
  const headers = {};
  if (authToken) headers['x-auth-token'] = authToken;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(5000)
  });
  return {
    status: response.status,
    body: response.status === 204 ? null : await response.json()
  };
}

test('vote and notification references consistently distinguish User and Admin accounts', async (t) => {
  const originals = {
    adminFindById: Admin.findById,
    userFindById: User.findById,
    questionFindById: Question.findById,
    questionSave: Question.prototype.save,
    notificationFind: Notification.find,
    notificationUpdateMany: Notification.updateMany,
    notificationFindOneAndUpdate: Notification.findOneAndUpdate,
    notificationFindOneAndDelete: Notification.findOneAndDelete,
    notificationSave: Notification.prototype.save
  };
  const admin = { _id: sharedId, email: 'admin@example.test', name: 'Admin', spurtiPoints: 10 };
  const user = { _id: sharedId, email: 'user@example.test', name: 'User', spurtiPoints: 10 };
  const sender = { _id: userId, email: 'sender@example.test', name: 'Sender', spurtiPoints: 10 };
  const reply = { _id: replyId, text: 'Existing reply', upvotes: [], downvotes: [] };
  const question = {
    _id: questionId,
    question: 'Question',
    createdBy: sharedId,
    createdByModel: 'Admin',
    upvotes: [],
    downvotes: [],
    replies: [reply],
    async save() {}
  };
  question.replies.id = (id) => question.replies.find((item) => item._id === id) || null;
  const savedNotifications = [];
  let notificationFilters = [];
  let updatedNotificationFilter;
  let deletedNotificationFilter;
  let markAllFilter;

  t.after(() => {
    Admin.findById = originals.adminFindById;
    User.findById = originals.userFindById;
    Question.findById = originals.questionFindById;
    Question.prototype.save = originals.questionSave;
    Notification.find = originals.notificationFind;
    Notification.updateMany = originals.notificationUpdateMany;
    Notification.findOneAndUpdate = originals.notificationFindOneAndUpdate;
    Notification.findOneAndDelete = originals.notificationFindOneAndDelete;
    Notification.prototype.save = originals.notificationSave;
  });

  Admin.findById = async (id) => id.toString() === sharedId ? admin : null;
  User.findById = async (id) => {
    if (id.toString() === sharedId) return user;
    if (id.toString() === userId) return sender;
    return null;
  };
  Question.findById = () => queryResult(question);
  Question.prototype.save = async function saveQuestion() { return this; };
  Notification.prototype.save = async function saveNotification() {
    savedNotifications.push(this);
    return this;
  };
  Notification.find = (filter) => {
    notificationFilters.push(filter);
    return queryResult([]);
  };
  Notification.updateMany = async (filter) => { markAllFilter = filter; };
  Notification.findOneAndUpdate = async (filter) => {
    updatedNotificationFilter = filter;
    return { _id: notificationId, ...filter, isRead: true };
  };
  Notification.findOneAndDelete = async (filter) => {
    deletedNotificationFilter = filter;
    return { _id: notificationId };
  };

  const app = express();
  app.use(express.json());
  app.use('/api/questions', questionsRouter);
  app.use('/api/notifications', notificationsRouter);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const userToken = token(sharedId, user.email);
  const adminToken = token(sharedId, admin.email);
  const senderToken = token(userId, sender.email);

  await t.test('Question voting keeps colliding User and Admin IDs separate and counts both', async () => {
    assert.equal((await request(server, 'POST', `/api/questions/${questionId}/upvote`, userToken, {})).status, 200);
    assert.equal((await request(server, 'POST', `/api/questions/${questionId}/upvote`, adminToken, {})).status, 200);
    assert.deepEqual(question.upvotes.map(String), [sharedId]);
    assert.deepEqual(question.adminUpvotes.map(String), [sharedId]);
    assert.equal(question.upvoteCount, 2);

    assert.equal((await request(server, 'POST', `/api/questions/${questionId}/downvote`, userToken, {})).status, 200);
    assert.equal(question.upvotes.length, 0);
    assert.deepEqual(question.downvotes.map(String), [sharedId]);
    assert.equal(question.adminUpvotes.length, 1);
    assert.equal(question.downvoteCount, 1);

    assert.equal((await request(server, 'POST', `/api/questions/${questionId}/downvote`, userToken, {})).status, 200);
    assert.equal(question.downvotes.length, 0);
    assert.equal(question.adminUpvotes.length, 1);
    assert.equal(question.downvoteCount, 0);
  });

  await t.test('Reply voting is model-aware and response keeps unified vote arrays tagged by model', async () => {
    assert.equal((await request(server, 'POST', `/api/questions/${questionId}/replies/${replyId}/upvote`, userToken, {})).status, 200);
    assert.equal((await request(server, 'POST', `/api/questions/${questionId}/replies/${replyId}/upvote`, adminToken, {})).status, 200);
    assert.equal(reply.upvotes.length, 1);
    assert.equal(reply.adminUpvotes.length, 1);
    assert.equal(reply.upvoteCount, 2);

    const result = await request(server, 'POST', `/api/questions/${questionId}/upvote`, adminToken, {});
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.question.upvotes.map((voter) => voter.accountModel), ['Admin']);
    assert.equal(Object.hasOwn(result.body.question, 'adminUpvotes'), false);
  });

  await t.test('Reply notifications store the owner collection and protect colliding recipient IDs', async () => {
    const result = await request(server, 'POST', `/api/questions/${questionId}/reply`, senderToken, { text: 'A new reply' });
    assert.equal(result.status, 201);
    assert.equal(savedNotifications.length, 1);
    assert.equal(savedNotifications[0].userId.toString(), sharedId);
    assert.equal(savedNotifications[0].userModel, 'Admin');
  });

  await t.test('Notification reads and mutations are scoped to identity model; legacy User rows remain queryable', async () => {
    assert.equal((await request(server, 'GET', '/api/notifications', userToken)).status, 200);
    assert.deepEqual(notificationFilters.at(-1), {
      userId: sharedId,
      $or: [{ userModel: 'User' }, { userModel: { $exists: false } }]
    });

    assert.equal((await request(server, 'GET', '/api/notifications', adminToken)).status, 200);
    assert.deepEqual(notificationFilters.at(-1), { userId: sharedId, userModel: 'Admin' });

    assert.equal((await request(server, 'POST', '/api/notifications/mark-read', adminToken, {})).status, 200);
    assert.deepEqual(markAllFilter, { userId: sharedId, userModel: 'Admin', isRead: false });

    assert.equal((await request(server, 'POST', `/api/notifications/${notificationId}/read`, userToken, {})).status, 200);
    assert.deepEqual(updatedNotificationFilter, {
      _id: notificationId,
      userId: sharedId,
      $or: [{ userModel: 'User' }, { userModel: { $exists: false } }]
    });

    assert.equal((await request(server, 'DELETE', `/api/notifications/${notificationId}`, adminToken)).status, 200);
    assert.deepEqual(deletedNotificationFilter, {
      _id: notificationId,
      userId: sharedId,
      userModel: 'Admin'
    });
  });

  await t.test('Schemas retain legacy User defaults and declare Admin references', () => {
    assert.equal(Question.schema.path('adminUpvotes').caster.options.ref, 'Admin');
    assert.equal(Question.schema.path('adminDownvotes').caster.options.ref, 'Admin');
    const replySchema = Question.schema.path('replies').schema;
    assert.equal(replySchema.path('adminUpvotes').caster.options.ref, 'Admin');
    assert.equal(replySchema.path('adminDownvotes').caster.options.ref, 'Admin');
    assert.equal(Notification.schema.path('userId').options.refPath, 'userModel');
    assert.equal(new Notification({ userId: userId, text: 'Legacy' }).userModel, 'User');
  });
});
