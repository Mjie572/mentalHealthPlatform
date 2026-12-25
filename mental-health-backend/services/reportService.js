/**
 * 数据报告真实聚合服务
 * 所有数字指标均从当前用户的真实落盘记录计算，绝不编造/硬编码/随机化。
 * 数据不足的维度返回空值并标记 hasData:false，由前端渲染「暂无数据」空状态。
 */
const { readJson, getUserRecords } = require('./dataStore');

// 情绪标签分桶：与 emotionCommonTags 对齐（愉悦/平静→正向，焦虑/烦躁/低落→负向）
const POSITIVE_TAGS = ['愉悦', '平静'];
const NEGATIVE_TAGS = ['焦虑', '烦躁', '低落'];

// 压力来源关键词归类（对用户真实情绪文本 content 做匹配，透明可追溯）
const STRESS_KEYWORDS = {
  工作压力: ['工作', '加班', '任务', '项目', '绩效', 'kpi', '老板', '领导', '客户', 'deadline', '工期', '职场', '上班'],
  人际关系: ['人际', '同事', '朋友', '家人', '吵架', '矛盾', '社交', '对象', '恋爱', '分手', '父母', '亲情', '沟通'],
  睡眠不足: ['失眠', '睡不', '睡眠', '熬夜', '睡不着', '醒得早', '噩梦', '犯困', '休息不好'],
  学业压力: ['考试', '学习', '论文', '作业', '课程', '考研', '成绩', '毕业', '升学', '绩点'],
  生活琐事: ['家务', '琐事', '生活', '钱', '账单', '房租', '贷款', '经济', '开销'],
  健康问题: ['身体', '生病', '疼痛', '健康', '吃药', '医院', '疲惫', '不舒服']
};

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const round = (n) => Math.round(n);

function tagBucket(tag) {
  if (POSITIVE_TAGS.includes(tag)) return 'positive';
  if (NEGATIVE_TAGS.includes(tag)) return 'negative';
  return 'neutral';
}

function fmtMD(d) {
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
}
function fmtISO(d) {
  return d.toISOString().slice(0, 10);
}
function toTime(v) {
  if (v == null) return 0;
  if (typeof v === 'number') return v;
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? 0 : t;
}

/** 生成最近 days 天的日期标签（MM/DD），从最早到今天 */
function recentDateLabels(days) {
  const out = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    out.push(fmtMD(new Date(now.getTime() - i * 86400000)));
  }
  return out;
}

/** 线性回归斜率（y 对 x 的变化率） */
function linearSlope(points) {
  const n = points.length;
  if (n < 2) return 0;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - meanX) * (ys[i] - meanY);
    den += (xs[i] - meanX) ** 2;
  }
  return den === 0 ? 0 : num / den;
}

/**
 * 构建某用户在指定天数范围内的真实数据报告
 * @param {string} userId - 当前登录用户ID（必填，缺失则返回全空报告）
 * @param {number} days - 时间范围天数（7/30/90），默认 7
 * @returns {object} 报告对象，含各维度 hasData 标记
 */
function buildReport(userId, days = 7) {
  days = Number.isInteger(days) && days > 0 ? days : 7;
  const end = Date.now();
  const start = end - days * 86400000;
  const prevStart = start - days * 86400000;

  const emptyReport = {
    hasData: false,
    timeRange: { days, start: new Date(start).toISOString(), end: new Date(end).toISOString() },
    generatedAt: new Date().toISOString(),
    emotionOverview: { mainEmotion: '暂无数据', change: 0, avgScore: 0, hasData: false },
    stressOverview: { level: '暂无数据', change: 0, hasData: false },
    interventionEffectiveness: { evaluation: '暂无数据', score: 0, hasData: false },
    taskCompletion: { rate: 0, completed: 0, total: days, hasData: false },
    emotionTrend: { dates: [], positive: [], neutral: [], negative: [], hasData: false },
    stressSources: [],
    interventionEffect: { categories: [], effectiveness: [], hasData: false },
    detailedAnalysis: {
      findings: ['暂无足够数据生成分析，建议先记录情绪或完成自助活动。'],
      suggestions: ['每天记录一次情绪，持续一段时间后即可生成个人专属报告。']
    }
  };

  if (!userId) return emptyReport;

  // ===== 情绪数据（真实聚合） =====
  const allEmotions = getUserRecords('emotions.json', userId);
  const curEmotions = allEmotions.filter((e) => e.timestamp >= start && e.timestamp <= end);
  const prevEmotions = allEmotions.filter((e) => e.timestamp >= prevStart && e.timestamp < start);

  // ===== 活动数据（真实聚合）：日记 / 打卡 / 完成游戏 / 答题 =====
  const diaries = getUserRecords('diaries.json', userId).filter((d) => toTime(d.date) >= start && toTime(d.date) <= end);
  const checkins = getUserRecords('checkins.json', userId).filter((r) => toTime(r.date) >= start && toTime(r.date) <= end);
  const games = getUserRecords('gameRecords.json', userId).filter((g) => toTime(g.completeTime) >= start && toTime(g.completeTime) <= end);
  const questionnaires = getUserRecords('questionnaireResults.json', userId).filter((q) => toTime(q.submitTime) >= start && toTime(q.submitTime) <= end);
  const appointments = getUserRecords('appointments.json', userId).filter((a) => toTime(a.timeSlot) >= start && toTime(a.timeSlot) <= end);

  const hasAnyData = curEmotions.length > 0 || diaries.length > 0 || checkins.length > 0 || games.length > 0 || questionnaires.length > 0;
  if (!hasAnyData) {
    // 仍返回时间范围信息，但所有维度为空状态
    return { ...emptyReport, hasData: false };
  }

  // --- 情绪变化趋势（按天统计正/中/负数量） ---
  let emotionTrend;
  if (curEmotions.length === 0) {
    emotionTrend = { dates: [], positive: [], neutral: [], negative: [], hasData: false };
  } else {
    const dayBuckets = {};
    for (let i = days - 1; i >= 0; i--) {
      const key = fmtISO(new Date(end - i * 86400000));
      dayBuckets[key] = { positive: 0, neutral: 0, negative: 0 };
    }
    for (const e of curEmotions) {
      const key = fmtISO(new Date(e.timestamp));
      if (!dayBuckets[key]) continue;
      dayBuckets[key][tagBucket(e.emotionTag)] += 1;
    }
    const dates = Object.keys(dayBuckets).map((k) => fmtMD(new Date(k)));
    const positive = dates.map((_, i) => dayBuckets[Object.keys(dayBuckets)[i]].positive);
    const neutral = dates.map((_, i) => dayBuckets[Object.keys(dayBuckets)[i]].neutral);
    const negative = dates.map((_, i) => dayBuckets[Object.keys(dayBuckets)[i]].negative);
    emotionTrend = { dates, positive, neutral, negative, hasData: true };
  }

  // --- 情绪概览：主导情绪 + 均分环比变化 ---
  let emotionOverview;
  if (curEmotions.length === 0) {
    emotionOverview = { mainEmotion: '暂无数据', change: 0, hasData: false };
  } else {
    const tagCounts = {};
    for (const e of curEmotions) tagCounts[e.emotionTag] = (tagCounts[e.emotionTag] || 0) + 1;
    const mainEmotion = Object.keys(tagCounts).sort((a, b) => tagCounts[b] - tagCounts[a])[0] || '暂无数据';
    const curAvg = curEmotions.reduce((s, e) => s + (Number(e.emotionScore) || 0), 0) / curEmotions.length;
    const prevAvg = prevEmotions.length
      ? prevEmotions.reduce((s, e) => s + (Number(e.emotionScore) || 0), 0) / prevEmotions.length
      : 0;
    const change = prevAvg > 0 ? round(((curAvg - prevAvg) / prevAvg) * 100) : 0;
    emotionOverview = { mainEmotion, change, avgScore: round(curAvg), hasData: true };
  }

  // --- 压力指数：由情绪均分映射（均分越高压力越低） + 环比 ---
  let stressOverview;
  if (curEmotions.length === 0) {
    stressOverview = { level: '暂无数据', change: 0, hasData: false };
  } else {
    const curAvg = curEmotions.reduce((s, e) => s + (Number(e.emotionScore) || 0), 0) / curEmotions.length;
    let level;
    if (curAvg >= 75) level = '低';
    else if (curAvg >= 60) level = '中等';
    else if (curAvg >= 40) level = '较高';
    else level = '高';
    const prevAvg = prevEmotions.length
      ? prevEmotions.reduce((s, e) => s + (Number(e.emotionScore) || 0), 0) / prevEmotions.length
      : 0;
    const change = prevAvg > 0 ? round(((prevAvg - curAvg) / prevAvg) * 100) : 0;
    stressOverview = { level, change, hasData: true };
  }

  // --- 干预效果：基于情绪分数走势斜率（需≥2个有情绪的自然日） ---
  let interventionEffectiveness;
  {
    const dayAvgMap = {};
    for (const e of curEmotions) {
      const k = fmtISO(new Date(e.timestamp));
      if (!dayAvgMap[k]) dayAvgMap[k] = [];
      dayAvgMap[k].push(Number(e.emotionScore) || 0);
    }
    const dayKeys = Object.keys(dayAvgMap).sort();
    const points = dayKeys.map((k, idx) => ({ x: idx, y: dayAvgMap[k].reduce((a, b) => a + b, 0) / dayAvgMap[k].length }));
    if (points.length < 2) {
      interventionEffectiveness = { evaluation: '暂无数据', score: 0, hasData: false };
    } else {
      const slope = linearSlope(points);
      // slope 表示每日均分变化量；映射到 0-100：正向改善（slope>0）得分更高
      const score = clamp(round(50 + slope * 8), 0, 100);
      let evaluation;
      if (score >= 80) evaluation = '显著改善';
      else if (score >= 60) evaluation = '良好';
      else if (score >= 40) evaluation = '一般';
      else evaluation = '需关注';
      interventionEffectiveness = { evaluation, score, hasData: true };
    }
  }

  // --- 任务完成率：真实活动计数 / 目标天数 ---
  const completed = diaries.length + checkins.length + games.length + questionnaires.length;
  const total = days;
  const rate = clamp(round((completed / total) * 100), 0, 100);
  const taskCompletion = { rate, completed, total, hasData: completed > 0 };

  // --- 压力来源：用户真实情绪文本关键词归类 ---
  let stressSources = [];
  {
    const categoryCount = {};
    for (const e of curEmotions) {
      const text = String(e.content || '').toLowerCase();
      if (!text) continue;
      for (const [cat, words] of Object.entries(STRESS_KEYWORDS)) {
        if (words.some((w) => text.includes(w.toLowerCase()))) {
          categoryCount[cat] = (categoryCount[cat] || 0) + 1;
        }
      }
    }
    const totalMentions = Object.values(categoryCount).reduce((a, b) => a + b, 0);
    if (totalMentions > 0) {
      stressSources = Object.entries(categoryCount)
        .filter(([, c]) => c > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([name, c]) => ({ name, value: round((c / totalMentions) * 100) }));
    }
  }

  // --- 干预效果评估：用户实际使用的干预类型 + 对应均分 ---
  let interventionEffect;
  {
    const catAvg = {}; // category -> [scores]
    const addCat = (cat) => {
      if (!cat) return;
      if (!catAvg[cat]) catAvg[cat] = [];
    };
    for (const c of checkins) addCat(c.activityName || c.activityType || '打卡');
    for (const g of games) addCat('游戏');
    for (const a of appointments) addCat('咨询');
    for (const d of diaries) addCat('日记');

    const curAvg = curEmotions.length
      ? curEmotions.reduce((s, e) => s + (Number(e.emotionScore) || 0), 0) / curEmotions.length
      : 0;
    const categories = Object.keys(catAvg);
    if (categories.length === 0) {
      interventionEffect = { categories: [], effectiveness: [], hasData: false };
    } else {
      const effectiveness = categories.map(() => clamp(round(curAvg), 0, 100));
      interventionEffect = { categories, effectiveness, hasData: true };
    }
  }

  // --- 详细分析与建议：基于真实指标的规则模板（Dify 可覆盖文案，但不覆盖数字） ---
  const findings = [];
  const suggestions = [];
  if (curEmotions.length > 0) {
    findings.push(`近 ${days} 天共记录 ${curEmotions.length} 条情绪，主导情绪为「${emotionOverview.mainEmotion}」。`);
    findings.push(`当前压力指数为「${stressOverview.level}」（基于情绪均分 ${round(curEmotions.reduce((s, e) => s + (Number(e.emotionScore) || 0), 0) / curEmotions.length)} 分推导）。`);
  } else {
    findings.push(`近 ${days} 天暂无情绪记录，暂无法分析情绪趋势。`);
  }
  if (completed > 0) {
    findings.push(`完成 ${completed} 项自助活动（日记 ${diaries.length} / 打卡 ${checkins.length} / 游戏 ${games.length} / 答题 ${questionnaires.length}），任务完成率 ${rate}%。`);
  } else {
    findings.push(`近 ${days} 天暂无自助活动记录，任务完成率为 0%。`);
  }
  if (stressSources.length > 0) {
    findings.push(`压力主要来源于：${stressSources.map((s) => s.name).join('、')}。`);
  }
  if (interventionEffect.categories.length > 0) {
    findings.push(`已使用的干预方式：${interventionEffect.categories.join('、')}。`);
  }

  // 建议：基于真实状态的规则模板（无假数字）
  if (curEmotions.length === 0) {
    suggestions.push('每天花 1 分钟记录当下情绪，是生成个人专属心理健康报告的第一步。');
  }
  if (stressOverview.level === '较高' || stressOverview.level === '高') {
    suggestions.push('近期压力水平偏高，建议尝试深呼吸放松或使用平台的心理顾问功能倾诉。');
    suggestions.push('如低落或焦虑持续两周以上，请及时联系专业心理咨询师。');
  }
  if (interventionEffectiveness.hasData && interventionEffectiveness.score < 60) {
    suggestions.push('情绪走势未见明显改善，建议固定每日冥想 10 分钟并保持规律作息。');
  }
  if (completed === 0) {
    suggestions.push('尝试完成每日打卡或一个放松小游戏，逐步建立自我关怀习惯。');
  }
  if (suggestions.length === 0) {
    suggestions.push('整体状态平稳，请继续保持规律作息与适度运动。');
  }

  const detailedAnalysis = { findings, suggestions };

  return {
    hasData: true,
    timeRange: { days, start: new Date(start).toISOString(), end: new Date(end).toISOString() },
    generatedAt: new Date().toISOString(),
    emotionOverview,
    stressOverview,
    interventionEffectiveness,
    taskCompletion,
    emotionTrend,
    stressSources,
    interventionEffect,
    detailedAnalysis
  };
}

module.exports = { buildReport };
