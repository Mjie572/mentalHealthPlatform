const axios = require('axios')
const fs = require('fs')
const path = require('path')
const { v4: uuidv4 } = require('uuid')
const { getCurrentUserId } = require('../services/responseHelper')
const { stripMarkdown, stripReasoning } = require('../utils/stripMarkdown')

const DIFY_BASE_URL = process.env.DIFY_BASE_URL || 'http://localhost/v1'
// 积极赋能模块使用独立的「积极鼓励官」智能体密钥；未配置时回退到全局 DIFY_API_KEY
const DIFY_API_KEY = process.env.DIFY_POSITIVE_API_KEY || process.env.DIFY_API_KEY || ''

// 本地降级鼓励语：Dify 不可用时保证页面仍可用（无报错运行）
const FALLBACK_ENCOURAGE_LIST = [
  '此刻的你已经很努力了，先给自己一个深呼吸吧 🌱 慢慢来，一切都会好起来的。',
  '你的感受都是被允许的。今天哪怕只做好一件小事，也值得被肯定 ✨',
  '抱一抱正在坚持的你 🌿 允许自己慢一点，你已经做得很好了。',
  '不论今天过得如何，你都值得被温柔以待。喝杯温水，让心歇一歇吧 ☕',
  '你不是一个人在面对这些。此刻，先把注意力放回呼吸上，我陪着你。'
]
const pickFallbackEncourage = (mood) => {
  const seed = String(mood || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0)
  const idx = Math.abs(seed) % FALLBACK_ENCOURAGE_LIST.length
  return FALLBACK_ENCOURAGE_LIST[idx]
}

// === Diary storage helpers ===
const DATA_DIR = path.join(__dirname, '..', 'data')
const DIARIES_FILE = path.join(DATA_DIR, 'diaries.json')
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR)
if (!fs.existsSync(DIARIES_FILE)) fs.writeFileSync(DIARIES_FILE, '[]')

const loadDiaries = () => {
  try {
    const raw = fs.readFileSync(DIARIES_FILE, 'utf-8')
    return JSON.parse(raw)
  } catch (e) {
    return []
  }
}

const saveDiaries = (list) => {
  fs.writeFileSync(DIARIES_FILE, JSON.stringify(list, null, 2), 'utf-8')
}

/**
 * POST /positive/content
 * Body: { "userMood": "用户输入的情绪/状态" }
 * Response: { code: 200, msg: 'success', data: { encourageText: '...' } }
 */
exports.postPositiveContent = async (req, res) => {
  try {
    const { userMood } = req.body || {}
    if (!userMood || !String(userMood).trim()) {
      return res.status(200).json({ code: 400, msg: '请输入日记内容或心情', data: null })
    }

    if (!DIFY_API_KEY) {
      console.warn('[positive] 未配置 DIFY_POSITIVE_API_KEY，使用本地降级鼓励语')
      return res.status(200).json({ code: 200, msg: 'success', data: { encourageText: pickFallbackEncourage(userMood) } })
    }

    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${DIFY_API_KEY}`,
      'Accept': 'text/event-stream'
    }

    // 使用 Dify 流式模式 (SSE)
    const payload = {
      query: String(userMood),
      inputs: { user_statement: String(userMood) },
      response_mode: 'streaming',
      user: 'web-user'
    }

    const url = `${DIFY_BASE_URL}/chat-messages`
    const resp = await axios.post(url, payload, { headers, responseType: 'stream', timeout: 30000 })

    let answer = ''
    let agentAnswer = ''
    let finished = false
    let responded = false

    const stream = resp.data

    stream.on('data', (chunk) => {
      const dataStr = chunk.toString()
      dataStr.split('\n').forEach((line) => {
        const trimmed = line.trim()
        if (!trimmed.startsWith('data:')) return
        const payloadStr = trimmed.slice('data:'.length).trim()
        if (!payloadStr || payloadStr === '[DONE]') return
        try {
          const json = JSON.parse(payloadStr)
          const event = json.event || json.type
          const evtData = json.data || json
          if (event === 'message' || event === 'agent_message' || event === 'message_replace') {
            // Dify Agent 应用会同时下发 message 与 agent_message 且内容相同，分别累积去重
            let chunk = ''
            if (typeof evtData.answer === 'string') chunk = evtData.answer
            else if (typeof evtData.content === 'string') chunk = evtData.content
            // 兼容 Dify Agent Chat App：从 message.content 段落中提取文本
            if (evtData.message && Array.isArray(evtData.message.content)) {
              for (const seg of evtData.message.content) {
                if (seg && seg.type === 'text' && typeof seg.text === 'string') {
                  chunk += seg.text
                }
              }
            }
            if (chunk) {
              if (event === 'agent_message') agentAnswer += chunk
              else answer += chunk
            }
          }
          if (event === 'message_end' || event === 'tts_message_end') {
            if (evtData && typeof evtData.answer === 'string' && !answer && !agentAnswer) answer = evtData.answer
            finished = true
            tryRespond()
            try { stream.destroy() } catch (_) {}
          }
          if (event === 'error') {
            finished = true
            tryRespond()
            try { stream.destroy() } catch (_) {}
          }
        } catch (e) {
          // ignore parse errors for non-JSON data
        }
      })
    })

    const tryRespond = () => {
      if (responded) return
      responded = true
      // 去重取一份，先剥离推理模型的 <think> 思考块，再清理为纯口语化文本
      const finalText = stripMarkdown(stripReasoning(answer || agentAnswer)).trim()
      if (finished && finalText) {
        return res.status(200).json({ code: 200, msg: 'success', data: { encourageText: finalText } })
      }
      return res.status(200).json({ code: 200, msg: 'success', data: { encourageText: pickFallbackEncourage(userMood) } })
    }

    stream.on('end', tryRespond)
    stream.on('close', tryRespond)
    stream.on('error', (err) => {
      console.error('Dify stream error:', err?.message || err)
      tryRespond()
    })
  } catch (error) {
    const errMsg = (error && error.message) || (error && error.response && error.response.status) || 'unknown'
    console.error('[positive] Dify error, fallback to local:', errMsg)
    // Dify 不可用时降级返回本地鼓励语，保证前端无报错
    const fallbackMood = (req.body && req.body.userMood) || ''
    return res.status(200).json({ code: 200, msg: 'success', data: { encourageText: pickFallbackEncourage(fallbackMood) } })
  }
}

/**
 * GET /positive/diary
 * Response: { code: 200, msg: 'success', data: Diary[] }
 */
exports.getDiaryList = (req, res) => {
  try {
    const userId = (req.query && req.query.userId) || getCurrentUserId(req)
    const all = loadDiaries()
    // 按用户隔离：无 userId 时返回空，历史无 userId 的脏数据不返回给任何用户
    const list = userId ? all.filter((d) => d && d.userId === userId) : []
    // 默认按 updatedAt desc 排序
    list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    return res.status(200).json({ code: 200, msg: 'success', data: list })
  } catch (e) {
    return res.status(200).json({ code: 500, msg: '获取日记失败，请稍后再试', data: null })
  }
}

/**
 * POST /positive/diary
 * Body: { content: string, date?: string(YYYY-MM-DD) }
 */
exports.createDiary = (req, res) => {
  try {
    const { content, date } = req.body || {}
    const userId = getCurrentUserId(req)
    if (!userId) {
      return res.status(200).json({ code: 401, msg: '请先登录后再记录日记', data: null })
    }
    if (!content || !String(content).trim()) {
      return res.status(200).json({ code: 400, msg: '请输入日记内容', data: null })
    }
    const list = loadDiaries()
    const now = new Date()
    const diary = {
      id: uuidv4(),
      userId,
      content: String(content).trim(),
      date: date && String(date).trim() ? String(date).trim() : now.toISOString().slice(0, 10),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    }
    list.push(diary)
    saveDiaries(list)
    return res.status(200).json({ code: 200, msg: 'success', data: diary })
  } catch (e) {
    return res.status(200).json({ code: 500, msg: '创建日记失败，请稍后再试', data: null })
  }
}

/**
 * PUT /positive/diary/:id
 * Body: { content?: string, date?: string(YYYY-MM-DD) }
 */
exports.updateDiary = (req, res) => {
  try {
    const { id } = req.params || {}
    const { content, date } = req.body || {}
    if (!id) {
      return res.status(200).json({ code: 400, msg: '缺少日记ID', data: null })
    }
    const list = loadDiaries()
    const idx = list.findIndex(d => d.id === id)
    if (idx === -1) {
      return res.status(200).json({ code: 404, msg: '日记不存在', data: null })
    }
    const now = new Date().toISOString()
    if (typeof content === 'string') {
      list[idx].content = String(content).trim()
    }
    if (typeof date === 'string' && date.trim()) {
      list[idx].date = String(date).trim()
    }
    list[idx].updatedAt = now
    saveDiaries(list)
    return res.status(200).json({ code: 200, msg: 'success', data: list[idx] })
  } catch (e) {
    return res.status(200).json({ code: 500, msg: '更新日记失败，请稍后再试', data: null })
  }
}