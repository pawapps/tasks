"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const mockingoose = require('mockingoose');
const supertest_1 = __importDefault(require("supertest"));
const app_1 = __importDefault(require("../src/app"));
const User_1 = require("../src/models/User");
const Task_1 = require("../src/models/Task");
const Board_1 = require("../src/models/Board");
const Token_1 = require("../src/models/Token");
jest.mock('../src/utils/mailer', () => ({ sendMail: jest.fn(async () => ({ messageId: 'mock' })) }));
jest.mock('../src/utils/webpush', () => ({ getVapidPublicKey: () => 'pk', sendPushNotification: jest.fn() }));
jest.setTimeout(20000);
test('health endpoint', async () => {
    const res = await (0, supertest_1.default)(app_1.default).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('ok', true);
});
test('signup, create task, list, delete (mocked models)', async () => {
    const email = `test+${Date.now()}@example.com`;
    const password = 'Password123!';
    const fakeUser = { _id: '507f1f77bcf86cd799439011', email, passwordHash: 'hash', isVerified: false };
    mockingoose(User_1.User).toReturn(null, 'findOne');
    mockingoose(User_1.User).toReturn(fakeUser, 'save');
    mockingoose(Token_1.Token).toReturn({}, 'save');
    const signup = await (0, supertest_1.default)(app_1.default).post('/auth/signup').send({ email, password });
    expect(signup.status).toBe(201);
    // create a JWT cookie directly to ensure authMiddleware sees the expected userId
    const jwt = require('jsonwebtoken');
    const token = jwt.sign({ id: fakeUser._id }, process.env.JWT_SECRET || 'dev_secret', { expiresIn: '7d' });
    const cookie = `token=${token}`;
    const fakeBoardId = 'bbb';
    const fakeTask = { _id: 'aaa', title: 'integration task', description: 'desc', owner: fakeUser._id, board: fakeBoardId };
    mockingoose(Task_1.Task).toReturn(fakeTask, 'save');
    mockingoose(Task_1.Task).toReturn([fakeTask], 'find');
    // Ensure Task.findById returns a document-like object with deleteOne mocked
    jest.spyOn(Task_1.Task, 'findById').mockResolvedValue({
        ...fakeTask,
        owner: fakeUser._id,
        deleteOne: async () => ({})
    });
    mockingoose(Board_1.Board).toReturn({ _id: fakeBoardId, owner: fakeUser._id }, 'findOne');
    const create = await (0, supertest_1.default)(app_1.default).post(`/boards/${fakeBoardId}/tasks`).set('cookie', cookie).send({ title: fakeTask.title, description: fakeTask.description });
    expect(create.status).toBe(201);
    const list = await (0, supertest_1.default)(app_1.default).get(`/boards/${fakeBoardId}/tasks`).set('cookie', cookie);
    expect(list.status).toBe(200);
    expect(Array.isArray(list.body)).toBe(true);
    expect(list.body.length).toBeGreaterThanOrEqual(1);
    const del = await (0, supertest_1.default)(app_1.default).delete(`/boards/${fakeBoardId}/tasks/${fakeTask._id}`).set('cookie', cookie);
    expect(del.status).toBe(200);
});
