<template>
  <div class="dashboard">
    <div class="dashboard-header">
      <h1 class="page-title">仪表盘</h1>
    </div>

    <!-- 欢迎横幅 -->
    <div class="welcome-banner">
      <div class="welcome-content">
        <h2 class="welcome-title">{{ greeting }}，{{ username }}</h2>
        <p class="welcome-subtitle">欢迎回到心灵花园 ✨</p>
        <p class="welcome-message" v-if="streakDays > 0">已连续打卡 {{ streakDays }} 天，继续加油！</p>
        <p class="welcome-message" v-else>今天也要好好爱自己，从记录心情开始吧。</p>
      </div>
      <div class="welcome-decoration">🌸</div>
    </div>

    <!-- 关键指标卡片 -->
    <div class="metrics-grid">
      <div class="metric-card metric-green">
        <div class="metric-icon">😊</div>
        <div class="metric-content">
          <div class="metric-value">{{ moodAvg }}</div>
          <div class="metric-label">平均心情</div>
          <div class="metric-period">近 30 天</div>
        </div>
      </div>
      <div class="metric-card metric-pink">
        <div class="metric-icon">🔥</div>
        <div class="metric-content">
          <div class="metric-value">{{ streakDays > 0 ? streakDays + '天' : '--' }}</div>
          <div class="metric-label">连续打卡</div>
          <div class="metric-hint" v-if="streakDays === 0">暂无打卡记录</div>
        </div>
      </div>
      <div class="metric-card metric-yellow">
        <div class="metric-icon">⭐</div>
        <div class="metric-content">
          <div class="metric-value">{{ activityCount }}</div>
          <div class="metric-label">活动参与</div>
          <div class="metric-period">近 30 天</div>
        </div>
      </div>
      <div class="metric-card metric-light-green">
        <div class="metric-icon">📈</div>
        <div class="metric-content">
          <div class="metric-value">{{ improvementText }}</div>
          <div class="metric-label">情绪改善</div>
          <div class="metric-period">近 30 天</div>
        </div>
      </div>
    </div>

    <div v-if="!loading && !hasData" class="empty-tip">暂无数据，去记录心情或完成一次自助活动吧～</div>

    <!-- 今日任务和AI诊疗 -->
    <div class="content-grid">
      <div class="tasks-section">
        <div class="section-header">
          <h3 class="section-title">今日建议</h3>
          <span class="section-subtitle" v-if="todayTasks.length">共 {{ todayTasks.length }} 项</span>
        </div>
        <div v-if="todayTasks.length" class="task-list">
          <div v-for="(task, i) in todayTasks" :key="i" class="task-item">
            <input type="checkbox" disabled />
            <span class="task-text">{{ task }}</span>
          </div>
        </div>
        <div v-else class="empty-tip-small">暂无建议任务</div>
      </div>

      <div class="ai-section">
        <div class="ai-card">
          <div class="ai-icon">🤖</div>
          <h4 class="ai-title">AI 顾问</h4>
          <p class="ai-desc">24 小时倾听陪伴</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { getDataReport, getPersonalizedPlan } from '@/api/personalized'
import { getCheckInRecords } from '@/api/decompress'

const loading = ref(false)
const report = ref(null)
const streakDays = ref(0)
const todayTasks = ref([])
const username = ref(localStorage.getItem('username') || '心灵旅行者')

const getUserId = () => localStorage.getItem('currentUserId') || ''

const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 6) return '夜深了'
  if (h < 12) return '早上好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
})

const moodAvg = computed(() => {
  const s = report.value && report.value.emotionOverview
  return s && s.hasData ? s.avgScore : '--'
})
const activityCount = computed(() => {
  const t = report.value && report.value.taskCompletion
  return t ? t.completed : 0
})
const improvementText = computed(() => {
  const e = report.value && report.value.interventionEffectiveness
  return e && e.hasData ? e.evaluation : '暂无'
})
const hasData = computed(() => !!(report.value && report.value.hasData))

/** 从打卡记录计算连续打卡天数（以今天或昨天为起点向前） */
function calcStreak(records) {
  if (!records || !records.length) return 0
  const fmt = (d) => {
    const dt = new Date(d)
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
  }
  const dates = new Set(records.map((r) => fmt(r.checkInTime || r.date)).filter(Boolean))
  if (!dates.size) return 0
  const sorted = Array.from(dates).sort((a, b) => new Date(b) - new Date(a))
  let cur = new Date()
  cur.setHours(0, 0, 0, 0)
  if (!dates.has(fmt(cur))) cur.setDate(cur.getDate() - 1)
  let streak = 0
  for (const d of sorted) {
    const rd = new Date(d); rd.setHours(0, 0, 0, 0)
    const exp = new Date(cur); exp.setHours(0, 0, 0, 0)
    const diff = Math.floor((exp - rd) / 86400000)
    if (diff === 0) { streak++; cur.setDate(cur.getDate() - 1) } else break
  }
  return streak
}

async function loadDashboard() {
  const userId = getUserId()
  if (!userId) return
  loading.value = true
  try {
    const [reportRes, checkinRes, planRes] = await Promise.all([
      getDataReport({ userId, days: 30 }),
      getCheckInRecords({ userId, startDate: '2020-01-01', endDate: '2099-12-31' }),
      getPersonalizedPlan({ userId }).catch(() => null)
    ])
    report.value = (reportRes && reportRes.data && reportRes.data.report) || null
    const records = (checkinRes && checkinRes.data) || []
    streakDays.value = calcStreak(records)
    const plan = (planRes && planRes.data && planRes.data.plan) || null
    todayTasks.value = plan && plan.report_data ? plan.report_data.map((c) => c.title).slice(0, 4) : []
  } catch (error) {
    console.error('[Dashboard] 加载失败:', error)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadDashboard()
})
</script>

<style scoped>
.dashboard { max-width: 1400px; margin: 0 auto; padding: 0; }
.dashboard-header { margin-bottom: 24px; }
.page-title { font-size: 24px; font-weight: 600; color: var(--text-primary, #333); }
.welcome-banner { position: relative; padding: 24px; background: linear-gradient(135deg, #e0f2fe, #f0f9ff); border-radius: 12px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: center; }
.welcome-title { margin: 0; font-size: 22px; color: #333; }
.welcome-subtitle { margin: 6px 0; color: #666; }
.welcome-message { margin: 0; color: #888; font-size: 14px; }
.welcome-decoration { font-size: 48px; }
.metrics-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 24px; }
.metric-card { background: #fff; border-radius: 10px; padding: 20px; display: flex; align-items: center; box-shadow: 0 2px 8px rgba(0,0,0,0.06); }
.metric-icon { font-size: 36px; margin-right: 14px; }
.metric-content { flex: 1; }
.metric-value { font-size: 26px; font-weight: 700; color: #333; }
.metric-label { font-size: 13px; color: #888; margin-top: 2px; }
.metric-period, .metric-hint { font-size: 12px; color: #aaa; margin-top: 2px; }
.metric-green { border-left: 4px solid #67c23a; }
.metric-pink { border-left: 4px solid #f56c6c; }
.metric-yellow { border-left: 4px solid #e6a23c; }
.metric-light-green { border-left: 4px solid #5b8ff9; }
.content-grid { display: grid; grid-template-columns: 2fr 1fr; gap: 20px; }
.tasks-section, .ai-section { background: #fff; border-radius: 10px; padding: 20px; box-shadow: 0 2px 8px rgba(0,0,0,0.06); }
.section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; }
.section-title { margin: 0; font-size: 16px; color: #333; }
.section-subtitle { font-size: 12px; color: #999; }
.task-list { display: flex; flex-direction: column; gap: 10px; }
.task-item { display: flex; align-items: center; gap: 10px; padding: 10px; background: #f9f9f9; border-radius: 6px; }
.task-text { font-size: 14px; color: #555; }
.ai-card { text-align: center; padding: 30px 0; }
.ai-icon { font-size: 48px; }
.ai-title { margin: 10px 0 4px; font-size: 16px; }
.ai-desc { margin: 0; color: #999; font-size: 13px; }
.empty-tip { text-align: center; color: #aaa; font-size: 14px; padding: 10px 0 20px; }
.empty-tip-small { text-align: center; color: #bbb; font-size: 13px; padding: 20px 0; }
@media (max-width: 900px) {
  .metrics-grid { grid-template-columns: repeat(2, 1fr); }
  .content-grid { grid-template-columns: 1fr; }
}
</style>
