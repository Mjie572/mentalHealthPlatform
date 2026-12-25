/**
 * 公共响应与用户上下文助手
 * 统一各路由模块中重复的 send() / getCurrentUserId() 实现
 */
const GlobalConfig = require('../config/GlobalConfig');

/**
 * 统一成功/失败响应格式：{ code, msg, data, timestamp }
 */
const send = (res, statusCode, data, message, code) => {
  return res.status(statusCode).json({
    code: code || statusCode,
    msg: message || '',
    data: data || null,
    timestamp: new Date().toISOString()
  });
};

/**
 * 从请求中解析当前用户 ID（兼容多种鉴权方式与未登录场景）
 */
const getCurrentUserId = (req) => {
  if (req.user && req.user.uid) return req.user.uid;
  if (req.session && req.session.userId) return req.session.userId;
  if (req.headers['x-user-id']) return req.headers['x-user-id'];
  if (req.body && req.body.userId) return req.body.userId;
  if (req.query && req.query.userId) return req.query.userId;
  return GlobalConfig.getCurrentUserId();
};

module.exports = { send, getCurrentUserId };
