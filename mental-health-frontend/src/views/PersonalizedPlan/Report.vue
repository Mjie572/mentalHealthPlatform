<template>
  <div class="personalized-report">
    <!-- 工具栏（打印时隐藏） -->
    <div class="page-header no-print">
      <div class="header-left">
        <h2>数据报告</h2>
        <p>心理健康状态分析与趋势</p>
      </div>
      <div class="header-actions">
        <select v-model.number="selectedDays" @change="loadReport" class="range-select">
          <option :value="7">近 7 天</option>
          <option :value="30">近 30 天</option>
          <option :value="90">近 90 天</option>
        </select>
        <button class="generate-btn" @click="generateReport" :disabled="loading">
          <span class="icon">📈</span>{{ loading ? '生成中...' : '生成最新报告' }}
        </button>
        <button class="export-btn" @click="printReport">🖨 打印 / PDF</button>
        <button class="export-btn" @click="exportImage" :disabled="exporting">{{ exporting ? '导出中...' : '🖼 导出图片' }}</button>
      </div>
    </div>

    <div v-if="statusMessage" class="status-banner no-print">{{ statusMessage }}</div>
    <div v-if="loading" class="loading-container">
      <div class="loading-spinner">🔄</div>
      <p>正在加载报告...</p>
    </div>

    <!-- 报告正文（导出区域） -->
    <div id="report-content" v-else class="report-container">
      <template v-if="reportData && reportData.hasData">
        <!-- 概览卡片 -->
        <div class="report-overview">
          <div class="overview-card">
            <div class="overview-icon">😊</div>
            <div class="overview-content">
              <h3>本周情绪状态</h3>
              <p class="overview-value">{{ reportData.emotionOverview.mainEmotion }}</p>
              <p v-if="reportData.emotionOverview.hasData" class="overview-desc">相比上周期{{ reportData.emotionOverview.change >= 0 ? '上升' : '下降' }}{{ Math.abs(reportData.emotionOverview.change) }}%</p>
              <p v-else class="overview-desc muted">暂无数据</p>
            </div>
          </div>
          <div class="overview-card">
            <div class="overview-icon">📊</div>
            <div class="overview-content">
              <h3>压力指数</h3>
              <p class="overview-value">{{ reportData.stressOverview.level }}</p>
              <p v-if="reportData.stressOverview.hasData" class="overview-desc">相比上周期{{ reportData.stressOverview.change >= 0 ? '上升' : '下降' }}{{ Math.abs(reportData.stressOverview.change) }}%</p>
              <p v-else class="overview-desc muted">暂无数据</p>
            </div>
          </div>
          <div class="overview-card">
            <div class="overview-icon">💪</div>
            <div class="overview-content">
              <h3>干预效果</h3>
              <p class="overview-value">{{ reportData.interventionEffectiveness.evaluation }}</p>
              <p v-if="reportData.interventionEffectiveness.hasData" class="overview-desc">{{ reportData.interventionEffectiveness.score }}/100</p>
              <p v-else class="overview-desc muted">暂无数据</p>
            </div>
          </div>
          <div class="overview-card">
            <div class="overview-icon">✅</div>
            <div class="overview-content">
              <h3>任务完成率</h3>
              <p class="overview-value">{{ reportData.taskCompletion.rate }}%</p>
              <p class="overview-desc">{{ reportData.taskCompletion.completed }}/{{ reportData.taskCompletion.total }} 项活动</p>
            </div>
          </div>
        </div>

        <!-- 情绪变化趋势 -->
        <div class="chart-section">
          <h3 class="section-title">情绪变化趋势</h3>
          <div class="chart-wrap">
            <canvas v-show="reportData.emotionTrend.hasData" ref="trendCanvas" class="chart-canvas"></canvas>
            <div v-if="!reportData.emotionTrend.hasData" class="empty-tip">暂无数据</div>
          </div>
        </div>

        <!-- 压力来源 -->
        <div class="chart-section">
          <h3 class="section-title">压力来源分析</h3>
          <div class="chart-wrap">
            <canvas v-show="reportData.stressSources && reportData.stressSources.length" ref="sourceCanvas" class="chart-canvas"></canvas>
            <div v-if="!reportData.stressSources || !reportData.stressSources.length" class="empty-tip">暂无数据</div>
          </div>
        </div>

        <!-- 干预效果 -->
        <div class="chart-section">
          <h3 class="section-title">干预效果评估</h3>
          <div class="chart-wrap">
            <canvas v-show="reportData.interventionEffect.hasData" ref="effectCanvas" class="chart-canvas"></canvas>
            <div v-if="!reportData.interventionEffect.hasData" class="empty-tip">暂无数据</div>
          </div>
        </div>

        <!-- 详细分析 -->
        <div class="analysis-section">
          <h3 class="section-title">详细分析与建议</h3>
          <div class="analysis-content">
            <div class="analysis-item">
              <h4>🎯 主要发现</h4>
              <ul>
                <li v-for="(finding, index) in reportData.detailedAnalysis.findings" :key="'f'+index">{{ finding }}</li>
              </ul>
            </div>
            <div class="analysis-item">
              <h4>💡 改进建议</h4>
              <ul>
                <li v-for="(suggestion, index) in reportData.detailedAnalysis.suggestions" :key="'s'+index">{{ suggestion }}</li>
              </ul>
            </div>
          </div>
        </div>
      </template>

      <!-- 无数据空状态 -->
      <div v-else class="empty-state">
        <div class="empty-icon">📭</div>
        <p class="empty-title">暂无足够数据生成报告</p>
        <p class="empty-hint">请先记录情绪或完成自助活动，持续一段时间后即可生成专属报告。</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, nextTick } from 'vue'
import { getDataReport, executeDifyWorkflow } from '@/api/personalized'
import html2canvas from 'html2canvas'

// 从 localStorage 取登录时写入的真实 userId（store 在登录后已同步）
const getUserId = () => localStorage.getItem('currentUserId') || ''

const selectedDays = ref(7)
const loading = ref(false)
const exporting = ref(false)
const statusMessage = ref('')
const reportData = ref(null)
const trendCanvas = ref(null)
const sourceCanvas = ref(null)
const effectCanvas = ref(null)

/** 空报告骨架（字段与后端一致，便于模板安全访问） */
function emptyReport() {
  return {
    hasData: false,
    emotionOverview: { mainEmotion: '暂无数据', change: 0, hasData: false },
    stressOverview: { level: '暂无数据', change: 0, hasData: false },
    interventionEffectiveness: { evaluation: '暂无数据', score: 0, hasData: false },
    taskCompletion: { rate: 0, completed: 0, total: 7, hasData: false },
    emotionTrend: { dates: [], positive: [], neutral: [], negative: [], hasData: false },
    stressSources: [],
    interventionEffect: { categories: [], effectiveness: [], hasData: false },
    detailedAnalysis: { findings: [], suggestions: [] }
  }
}

/** 读取真实报告（数字来自后端聚合，无任何前端假数据） */
async function loadReport() {
  const userId = getUserId()
  if (!userId) {
    statusMessage.value = '请先登录后再查看数据报告'
    reportData.value = emptyReport()
    return
  }
  loading.value = true
  statusMessage.value = ''
  try {
    const res = await getDataReport({ userId, days: selectedDays.value })
    reportData.value = (res && res.data && res.data.report) || emptyReport()
    await nextTick()
    drawAll()
  } catch (error) {
    console.error('[Report] 加载报告失败:', error)
    statusMessage.value = '报告加载失败，请稍后重试'
    reportData.value = emptyReport()
  } finally {
    loading.value = false
  }
}

/** 生成最新报告：后端真实聚合 + Dify 定性文案 */
async function generateReport() {
  const userId = getUserId()
  if (!userId) {
    statusMessage.value = '请先登录后再生成报告'
    return
  }
  loading.value = true
  statusMessage.value = ''
  try {
    const res = await executeDifyWorkflow('report', { user_id: userId, days: selectedDays.value })
    reportData.value = (res && res.data && res.data.report) || emptyReport()
    await nextTick()
    drawAll()
    statusMessage.value = '报告已更新'
  } catch (error) {
    console.error('[Report] 生成报告失败:', error)
    statusMessage.value = '报告生成失败，请稍后重试'
  } finally {
    loading.value = false
  }
}

/** 打印 / 导出 PDF：浏览器打印对话框，打印样式仅保留报告正文 */
function printReport() {
  window.print()
}

/** 导出 PNG：用 html2canvas 渲染报告正文并下载 */
async function exportImage() {
  const el = document.getElementById('report-content')
  if (!el) return
  exporting.value = true
  try {
    const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true })
    const link = document.createElement('a')
    const stamp = new Date().toISOString().slice(0, 10)
    link.download = `心理健康报告_${stamp}.png`
    link.href = canvas.toDataURL('image/png')
    link.click()
  } catch (error) {
    console.error('[Report] 导出图片失败:', error)
    statusMessage.value = '导出图片失败，请稍后重试'
  } finally {
    exporting.value = false
  }
}

// ========== Canvas 图表绘制（数据全部来自真实接口） ==========

function setupCanvas(canvas, w = 600, h = 260) {
  if (!canvas) return null
  const dpr = window.devicePixelRatio || 1
  canvas.width = w * dpr
  canvas.height = h * dpr
  canvas.style.width = w + 'px'
  canvas.style.height = h + 'px'
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)
  return ctx
}

function drawTrend() {
  const ctx = setupCanvas(trendCanvas.value)
  if (!ctx) return
  const data = reportData.value.emotionTrend
  const { dates, positive, neutral, negative } = data
  if (!dates || !dates.length) return
  const W = 600, H = 260, padL = 40, padR = 20, padT = 20, padB = 30
  ctx.clearRect(0, 0, W, H)
  const n = dates.length
  const groupW = (W - padL - padR) / n
  const barW = Math.max(2, groupW * 0.5)
  const totals = dates.map((_, i) => (positive[i] || 0) + (neutral[i] || 0) + (negative[i] || 0))
  const yMax = Math.max(1, ...totals)
  const innerH = H - padT - padB
  // y 轴刻度
  ctx.fillStyle = '#999'; ctx.font = '11px sans-serif'; ctx.textAlign = 'right'
  for (let i = 0; i <= 4; i++) {
    const val = Math.round((yMax / 4) * i)
    const y = H - padB - (innerH / 4) * i
    ctx.fillText(val, padL - 6, y + 4)
    ctx.strokeStyle = '#f0f0f0'; ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke()
  }
  // 堆叠柱：底部 negative（红）、中部 neutral（灰）、顶部 positive（绿）
  for (let i = 0; i < n; i++) {
    const x = padL + i * groupW + (groupW - barW) / 2
    let base = H - padB
    const draw = (val, color) => {
      const h = (val / yMax) * innerH
      ctx.fillStyle = color
      ctx.fillRect(x, base - h, barW, h)
      base -= h
    }
    draw(negative[i] || 0, '#f56c6c')
    draw(neutral[i] || 0, '#c0c4cc')
    draw(positive[i] || 0, '#67c23a')
  }
  // x 轴标签（数据点多时稀疏显示）
  ctx.fillStyle = '#999'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center'
  const step = Math.max(1, Math.ceil(n / 10))
  for (let i = 0; i < n; i += step) {
    ctx.fillText(dates[i], padL + i * groupW + groupW / 2, H - padB + 16)
  }
}

function drawPie() {
  const ctx = setupCanvas(sourceCanvas.value)
  if (!ctx) return
  const data = reportData.value.stressSources || []
  if (!data.length) return
  const W = 600, H = 260
  ctx.clearRect(0, 0, W, H)
  const colors = ['#5b8ff9', '#5ad8a6', '#f6bd16', '#e86452', '#6dc8ec', '#9270ca', '#ff9845']
  const total = data.reduce((s, d) => s + (Number(d.value) || 0), 0) || 1
  const cx = 170, cy = H / 2, r = 90
  let start = -Math.PI / 2
  data.forEach((d, i) => {
    const ang = ((Number(d.value) || 0) / total) * Math.PI * 2
    ctx.fillStyle = colors[i % colors.length]
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, start, start + ang); ctx.closePath(); ctx.fill()
    start += ang
  })
  // 图例
  ctx.textAlign = 'left'; ctx.font = '12px sans-serif'
  data.forEach((d, i) => {
    const y = 40 + i * 24
    ctx.fillStyle = colors[i % colors.length]
    ctx.fillRect(300, y - 10, 14, 14)
    ctx.fillStyle = '#333'
    ctx.fillText(`${d.name} ${d.value}%`, 322, y)
  })
}

function drawEffect() {
  const ctx = setupCanvas(effectCanvas.value)
  if (!ctx) return
  const data = reportData.value.interventionEffect
  const cats = data.categories || []
  const vals = data.effectiveness || []
  if (!cats.length) return
  const W = 600, H = 260, padL = 40, padR = 20, padT = 20, padB = 40
  ctx.clearRect(0, 0, W, H)
  const n = cats.length
  const innerW = W - padL - padR, innerH = H - padT - padB
  // y 轴 0-100
  ctx.fillStyle = '#999'; ctx.font = '11px sans-serif'; ctx.textAlign = 'right'
  for (let i = 0; i <= 4; i++) {
    const val = 25 * i
    const y = H - padB - (innerH / 4) * i
    ctx.fillText(val, padL - 6, y + 4)
    ctx.strokeStyle = '#f0f0f0'; ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke()
  }
  const stepX = n > 1 ? innerW / (n - 1) : 0
  ctx.strokeStyle = '#5b8ff9'; ctx.lineWidth = 2; ctx.beginPath()
  for (let i = 0; i < n; i++) {
    const x = n > 1 ? padL + i * stepX : padL + innerW / 2
    const y = H - padB - ((Number(vals[i]) || 0) / 100) * innerH
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
  }
  ctx.stroke()
  ctx.fillStyle = '#5b8ff9'
  for (let i = 0; i < n; i++) {
    const x = n > 1 ? padL + i * stepX : padL + innerW / 2
    const y = H - padB - ((Number(vals[i]) || 0) / 100) * innerH
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill()
  }
  // x 轴标签
  ctx.fillStyle = '#999'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'
  for (let i = 0; i < n; i++) {
    const x = n > 1 ? padL + i * stepX : padL + innerW / 2
    const label = cats[i].length > 4 ? cats[i].slice(0, 4) : cats[i]
    ctx.fillText(label, x, H - padB + 18)
  }
}

function drawAll() {
  drawTrend(); drawPie(); drawEffect()
}

onMounted(() => {
  loadReport()
})
</script>

<style scoped>
.personalized-report {
  max-width: 960px;
  margin: 0 auto;
  padding: 24px;
}
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
  flex-wrap: wrap;
  gap: 12px;
}
.page-header h2 { margin: 0; font-size: 22px; }
.page-header p { margin: 4px 0 0; color: #888; font-size: 13px; }
.header-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.range-select { padding: 6px 10px; border: 1px solid #dcdfe6; border-radius: 4px; font-size: 14px; }
.generate-btn, .export-btn {
  padding: 8px 14px; border: none; border-radius: 4px; cursor: pointer; font-size: 14px;
}
.generate-btn { background: #409eff; color: #fff; }
.generate-btn:disabled { opacity: .6; cursor: not-allowed; }
.export-btn { background: #fff; color: #409eff; border: 1px solid #409eff; }
.export-btn:disabled { opacity: .6; cursor: not-allowed; }
.status-banner { margin-bottom: 16px; padding: 10px 14px; background: #ecf5ff; color: #409eff; border-radius: 4px; font-size: 14px; }
.loading-container { text-align: center; padding: 60px 0; color: #999; }
.loading-spinner { font-size: 32px; margin-bottom: 10px; }
.report-container { background: #fff; border-radius: 8px; padding: 24px; }
.report-overview { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 24px; }
.overview-card { display: flex; align-items: center; padding: 18px; background: #f8faff; border-radius: 8px; border: 1px solid #eef1f6; }
.overview-icon { font-size: 32px; margin-right: 12px; }
.overview-content h3 { margin: 0; font-size: 13px; color: #888; font-weight: normal; }
.overview-value { margin: 6px 0 2px; font-size: 22px; font-weight: 600; color: #333; }
.overview-desc { margin: 0; font-size: 12px; color: #999; }
.overview-desc.muted { color: #bbb; }
.chart-section { margin-bottom: 24px; }
.section-title { font-size: 16px; margin: 0 0 12px; padding-left: 10px; border-left: 3px solid #409eff; }
.chart-wrap { position: relative; min-height: 260px; display: flex; align-items: center; justify-content: center; }
.chart-canvas { max-width: 100%; }
.empty-tip { color: #bbb; font-size: 14px; padding: 40px 0; }
.analysis-content { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
.analysis-item h4 { margin: 0 0 10px; font-size: 14px; color: #555; }
.analysis-item ul { margin: 0; padding-left: 20px; color: #666; font-size: 13px; line-height: 1.8; }
.empty-state { text-align: center; padding: 80px 0; color: #999; }
.empty-icon { font-size: 48px; margin-bottom: 12px; }
.empty-title { font-size: 18px; margin: 0 0 8px; }
.empty-hint { font-size: 13px; color: #bbb; margin: 0; }

/* 打印 / 导出 PDF：仅保留报告正文 */
@media print {
  .no-print { display: none !important; }
  .personalized-report { padding: 0; max-width: 100%; }
  .report-container { box-shadow: none; border: none; }
}
</style>
