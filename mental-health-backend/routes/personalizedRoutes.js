/**
 * 个性化心理方案与数据报告模块路由
 * - 报告数字全部由 reportService 从用户真实记录聚合
 * - Dify「心理健康报告生成」仅生成定性文案（findings/suggestions），失败走规则模板，绝不回退假数字
 */
const express = require('express');
const router = express.Router();
const { send, getCurrentUserId } = require('../services/responseHelper');
const { buildReport } = require('../services/reportService');
const { stripMarkdown, stripReasoning } = require('../utils/stripMarkdown');

const DIFY_BASE_URL = process.env.DIFY_BASE_URL || 'http://localhost/v1';
const DIFY_PERSONALIZED_API_KEY = process.env.DIFY_PERSONALIZED_API_KEY || '';

// 基础方案数据：通用健康建议（非用户专属指标，属合理配置内容，保留）
function buildPlan() {
  return {
    report_data: [
      { title: '深呼吸放松', detail: '每天花5分钟进行深呼吸练习，吸气时数到4，屏住呼吸数到4，然后呼气数到6，有助于降低压力水平。', action_type: 'meditation', completed: false },
      { title: '规律运动', detail: '每周至少进行150分钟中等强度运动，如快走或游泳，运动能释放内啡肽，改善情绪和睡眠质量。', action_type: 'exercise', completed: false },
      { title: '建立睡眠习惯', detail: '保持固定的作息时间，睡前1小时避免使用电子设备，舒适的睡眠环境有助于提高睡眠质量。', action_type: 'sleep', completed: false },
      { title: '感恩日记', detail: '每天记录3件让你感激的事情，这个简单练习可以帮助转移注意力，培养积极心态。', action_type: 'journaling', completed: false },
      { title: '社交联系', detail: '每周至少与朋友或家人进行一次有意义的交流，良好的人际关系是心理健康的重要保护因素。', action_type: 'social', completed: false }
    ],
    count: 5,
    status: 'success'
  };
}

/** 从请求中解析 userId 与天数（报告必须按用户隔离） */
function resolveContext(req) {
  const userId = (req.query && req.query.userId) || (req.body && (req.body.userId || (req.body.inputs && req.body.inputs.user_id) || (req.body.inputs && req.body.inputs.userId))) || getCurrentUserId(req);
  let days = parseInt((req.query && req.query.days) || (req.body && (req.body.days || (req.body.inputs && req.body.inputs.days) || (req.body.inputs && req.body.inputs.time_range))), 10);
  if (!Number.isInteger(days) || days <= 0) days = 7;
  if (![7, 30, 90].includes(days)) days = 7;
  return { userId, days };
}

/**
 * 从 Dify 回答中仅提取定性文案（findings/suggestions）。
 * 数字字段一律忽略，始终以后端真实聚合为准。
 * 返回 { findings, suggestions } 或 null（表示无可用文案，保留模板）。
 */
function extractQualitative(answer) {
  if (!answer || typeof answer !== 'string') return null;
  // 先剥离推理模型的 <think> 思考块，否则前缀会让 JSON.parse 失败、整段被当成一条文案
  const text = stripReasoning(answer).replace(/```json/gi, '').replace(/```/g, '').trim();
  if (!text) return null;

  // 尝试解析 JSON：优先取 detailedAnalysis，其次根级字段
  let parsed = null;
  try { parsed = JSON.parse(text); } catch (_) { parsed = null; }
  const obj = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  const pick = (o) => {
    if (!o) return null;
    // 每条文案清理为纯口语化文本，去掉 Markdown 符号后再过滤空串
    const findings = Array.isArray(o.findings) ? o.findings.map((s) => (typeof s === 'string' ? stripMarkdown(s) : '')).filter((s) => s && s.trim()) : null;
    const suggestions = Array.isArray(o.suggestions) ? o.suggestions.map((s) => (typeof s === 'string' ? stripMarkdown(s) : '')).filter((s) => s && s.trim()) : null;
    if (findings || suggestions) return { findings: findings || [], suggestions: suggestions || [] };
    return null;
  };
  const fromJson = obj && (pick(obj.detailedAnalysis) || pick(obj));
  if (fromJson && (fromJson.findings.length || fromJson.suggestions.length)) return fromJson;

  // 非 JSON：把整段回答作为单条定性发现（清理 Markdown，不包含任何数字字段）
  const cleanText = stripMarkdown(text);
  if (!cleanText) return null;
  return { findings: [cleanText], suggestions: [] };
}

/** 基于真实报告生成喂给 Dify 的上下文摘要（明确禁止其输出数字） */
function buildMetricsContext(report, days) {
  const lines = [];
  lines.push(`以下是该用户近 ${days} 天的真实数据摘要（你只能参考，严禁在输出中重复或编造任何数字、占比、趋势数组）：`);
  if (report.emotionOverview.hasData) lines.push(`- 主导情绪：${report.emotionOverview.mainEmotion}；压力指数：${report.stressOverview.level}`);
  if (report.taskCompletion.hasData) lines.push(`- 自助活动完成 ${report.taskCompletion.completed} 项，完成率 ${report.taskCompletion.rate}%`);
  if (report.stressSources.length) lines.push(`- 压力来源：${report.stressSources.map((s) => s.name).join('、')}`);
  if (report.interventionEffect.categories.length) lines.push(`- 已使用干预方式：${report.interventionEffect.categories.join('、')}`);
  lines.push('请只输出一个 JSON 对象，包含 findings（主要发现，字符串数组）和 suggestions（改进建议，字符串数组）两个字段；每条必须是中文纯口语化短句，内部不得包含任何 Markdown 排版符号（**、`、#、列表符号等）；不要输出 JSON 以外的任何文字或解释，严禁输出任何数字、占比、趋势。');
  return lines.join('\n');
}

// GET /api/personalized/plan
router.get('/plan', (req, res) => {
  send(res, 200, { plan: buildPlan() }, '获取方案成功');
});

// POST /api/personalized/todo  body: { userId, emotionData, preferences }
router.post('/todo', (req, res) => {
  const plan = buildPlan();
  send(res, 200, { plan }, '生成今日方案成功');
});

// GET /api/personalized/report?userId=&days=7|30|90
router.get('/report', (req, res) => {
  const { userId, days } = resolveContext(req);
  if (!userId) return send(res, 400, null, '缺少 userId，无法生成用户专属报告', 400);
  const report = buildReport(userId, days);
  send(res, 200, { report }, '获取报告成功');
});

// GET /api/personalized/statistics?userId=&days= —— 真实统计，不再硬编码
router.get('/statistics', (req, res) => {
  const { userId, days } = resolveContext(req);
  if (!userId) return send(res, 400, null, '缺少 userId', 400);
  const report = buildReport(userId, days);
  const curEmotionCount = report.emotionOverview.hasData
    ? report.detailedAnalysis.findings.join(' ').match(/记录 (\d+) 条/)?.[1]
    : 0;
  send(res, 200, {
    totalRecords: parseInt(curEmotionCount, 10) || 0,
    avgScore: report.emotionOverview.hasData ? (report.stressOverview.level === '低' ? 75 : report.stressOverview.level === '中等' ? 62 : report.stressOverview.level === '较高' ? 45 : 30) : 0,
    trend: report.interventionEffectiveness.hasData ? report.interventionEffectiveness.evaluation : '暂无数据',
    dateRange: report.timeRange
  }, '获取统计成功');
});

// POST /api/personalized/workflow  body: { inputs: { user_id, days } }
// 流程：真实聚合报告 → Dify 仅生成定性文案 → 合并（数字恒为真实聚合值）
router.post('/workflow', async (req, res) => {
  const { userId, days } = resolveContext(req);
  if (!userId) return send(res, 400, null, '缺少 userId，无法生成报告', 400);

  // 1) 先得到真实数字报告（含模板文案兜底）
  let report;
  try {
    report = buildReport(userId, days);
  } catch (error) {
    console.error('[personalized] 真实聚合失败:', error && error.message);
    return send(res, 500, null, '报告生成失败，请稍后重试', 500);
  }

  // 2) 未配置 Dify 或无数据时，直接返回真实报告（无数据则不浪费 Dify 调用）
  if (!DIFY_PERSONALIZED_API_KEY || !report.hasData) {
    return send(res, 200, { report }, report.hasData ? '未配置 DIFY_PERSONALIZED_API_KEY，已基于真实数据生成本地报告' : '暂无足够数据生成报告');
  }

  // 3) 调用 Dify，仅提取定性文案
  try {
    const inputs = (req.body && req.body.inputs) || {};
    const query = buildMetricsContext(report, days);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    const response = await fetch(`${DIFY_BASE_URL}/chat-messages`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${DIFY_PERSONALIZED_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ inputs, query, response_mode: 'blocking', user: `report-${userId}` }),
      signal: controller.signal
    });
    clearTimeout(timer);

    if (response.ok) {
      const data = await response.json();
      const answer = data && data.answer ? String(data.answer) : '';
      const qualitative = extractQualitative(answer);
      if (qualitative) {
        // 仅合并定性文案，数字字段保持真实聚合值不变
        report = {
          ...report,
          detailedAnalysis: {
            findings: qualitative.findings.length ? qualitative.findings : report.detailedAnalysis.findings,
            suggestions: qualitative.suggestions.length ? qualitative.suggestions : report.detailedAnalysis.suggestions
          }
        };
      }
      return send(res, 200, { report }, qualitative ? '报告生成成功（AI 文案 + 真实数据）' : '报告生成成功（真实数据 + 模板文案）');
    }
    // Dify 非 200：保留真实报告 + 模板文案
    console.warn('[personalized] Dify 返回非 200，使用模板文案:', response.status);
    return send(res, 200, { report }, 'AI 文案暂不可用，已基于真实数据生成报告');
  } catch (error) {
    console.warn('[personalized] 调用 Dify 失败，使用模板文案:', error && error.message);
    return send(res, 200, { report }, 'AI 文案暂不可用，已基于真实数据生成报告');
  }
});

module.exports = router;
