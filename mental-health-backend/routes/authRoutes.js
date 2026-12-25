/**
 * 认证模块路由：登录 / 注册
 * 数据持久化到 data/users.json（bcryptjs 加密密码）
 */
const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { send } = require('../services/responseHelper');

const DATA_DIR = path.join(__dirname, '../data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const JWT_SECRET = process.env.JWT_SECRET || 'mental-health-platform-dev-secret';

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, '[]', 'utf-8');

function readUsers() {
  try {
    return JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8') || '[]');
  } catch {
    return [];
  }
}

function writeUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf-8');
}

// 登录：POST /api/auth/login  body: { usernameOrEmail, password }
router.post('/login', (req, res) => {
  try {
    const { usernameOrEmail, password } = req.body || {};
    if (!usernameOrEmail || !password) {
      return send(res, 400, null, '请输入账号和密码', 400);
    }
    const users = readUsers();
    const user = users.find(u => u.username === usernameOrEmail || u.email === usernameOrEmail);
    if (!user) return send(res, 401, null, '账号不存在', 401);

    const ok = bcrypt.compareSync(password, user.password_hash);
    if (!ok) return send(res, 401, null, '密码错误', 401);

    const token = jwt.sign({ uid: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
    return send(res, 200, {
      token,
      user: { id: user.id, username: user.username, email: user.email }
    }, '登录成功');
  } catch (error) {
    console.error('登录错误:', error);
    return send(res, 500, null, '服务器错误：' + error.message, 500);
  }
});

// 注册：POST /api/auth/register  body: { username, email, password }
router.post('/register', (req, res) => {
  try {
    const { username, email, password } = req.body || {};
    if (!username || !email || !password) {
      return send(res, 400, null, '请完整填写注册信息', 400);
    }
    if (!/.+@.+\..+/.test(email)) return send(res, 400, null, '邮箱格式不正确', 400);
    if (password.length < 6) return send(res, 400, null, '密码长度至少6位', 400);

    const users = readUsers();
    if (users.some(u => u.username === username)) return send(res, 409, null, '用户名已存在', 409);
    if (users.some(u => u.email === email)) return send(res, 409, null, '邮箱已被注册', 409);

    const newUser = {
      id: uuidv4(),
      username,
      email,
      password_hash: bcrypt.hashSync(password, 10),
      createdAt: new Date().toISOString()
    };
    users.push(newUser);
    writeUsers(users);

    return send(res, 200, { id: newUser.id, username, email }, '注册成功');
  } catch (error) {
    console.error('注册错误:', error);
    return send(res, 500, null, '服务器错误：' + error.message, 500);
  }
});

module.exports = router;
