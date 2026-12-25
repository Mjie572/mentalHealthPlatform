/**
 * 统一的 JSON 文件持久化助手
 * 所有用户活动数据（情绪/日记/打卡/游戏/答题/预约/积分）均以 data/*.json 落盘，
 * 保证重启不丢、按 userId 隔离。报告聚合与各写入路由共用此模块，避免重复实现。
 */
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function filePath(name) {
  return path.join(DATA_DIR, name);
}

/** 读取 JSON 文件内容，不存在或解析失败时返回 fallback（默认 []） */
function readJson(name, fallback = []) {
  try {
    const p = filePath(name);
    if (!fs.existsSync(p)) return fallback;
    const raw = fs.readFileSync(p, 'utf-8');
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    console.error(`[dataStore] 读取 ${name} 失败:`, error && error.message);
    return fallback;
  }
}

/** 覆盖写入 JSON 文件 */
function writeJson(name, data) {
  fs.writeFileSync(filePath(name), JSON.stringify(data, null, 2), 'utf-8');
}

/** 追加一条记录到数组型 JSON 文件，返回更新后的列表 */
function appendRecord(name, record) {
  const list = readJson(name, []);
  list.push(record);
  writeJson(name, list);
  return list;
}

/** 读取某 JSON 文件中属于指定用户的记录（userId 缺失的历史脏数据自然排除）。
 *  兼容两种存储结构：数组型（每条带 userId）与按 userId 分组的对象型。 */
function getUserRecords(name, userId) {
  if (!userId) return [];
  const data = readJson(name, []);
  if (Array.isArray(data)) {
    return data.filter((r) => r && r.userId === userId);
  }
  if (data && typeof data === 'object') {
    return data[userId] || [];
  }
  return [];
}

module.exports = {
  DATA_DIR,
  filePath,
  readJson,
  writeJson,
  appendRecord,
  getUserRecords
};
