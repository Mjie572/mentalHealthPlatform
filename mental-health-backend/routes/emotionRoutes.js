/**
 * 模块1：AI情绪监控与预警模块 - 路由文件
 * 成员A开发：情绪数据采集接口、情绪档案查询接口
 * 文件命名规范：emotionRoutes.js（便于5人分工合并）
 */

const express = require('express')
const router = express.Router()
const fs = require('fs')
const path = require('path')
const { v4: uuidv4 } = require('uuid')
const emotionAnalyzeService = require('../services/emotionAnalyzeService')
const alertService = require('../services/alertService')
const { send, getCurrentUserId } = require('../services/responseHelper')

const DATA_DIR = path.join(__dirname, '../data')
const EMOTION_FILE = path.join(DATA_DIR, 'emotions.json')

// 确保数据目录和文件存在
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR)
if (!fs.existsSync(EMOTION_FILE)) fs.writeFileSync(EMOTION_FILE, '[]')

/**
 * 本地启发式情绪分析（Dify 不可用时的降级方案，保证情绪采集功能可用）
 */
function localAnalyzeEmotion(content) {
  const text = String(content || '')
  const rules = [
    { tag: '愉悦', score: 88, keywords: ['开心', '快乐', '高兴', '愉悦', '兴奋', '好开心', '幸福'] },
    { tag: '焦虑', score: 42, keywords: ['焦虑', '紧张', '担心', '害怕', '不安', '忐忑'] },
    { tag: '平静', score: 72, keywords: ['平静', '放松', '安静', '宁静', '还好', '一般'] },
    { tag: '烦躁', score: 38, keywords: ['烦躁', '生气', '愤怒', '恼火', '郁闷'] },
    { tag: '低落', score: 22, keywords: ['难过', '低落', '伤心', '悲伤', '绝望', '想哭'] }
  ]
  for (const rule of rules) {
    if (rule.keywords.some(k => text.includes(k))) {
      const advice = rule.tag === '愉悦' ? '继续保持积极心态，记录开心的瞬间'
        : rule.tag === '平静' ? '保持当前节奏，适度放松'
        : '尝试深呼吸或与信任的人倾诉，必要时寻求专业帮助'
      return {
        emotionTag: rule.tag,
        emotionScore: rule.score,
        analysis: `（本地分析）检测到「${rule.tag}」情绪倾向。建议：${advice}。`
      }
    }
  }
  return {
    emotionTag: '平静',
    emotionScore: 60,
    analysis: '（本地分析）未检测到明显情绪倾向，建议持续记录以观察变化。'
  }
}

/**
 * 情绪数据提交接口
 * 请求地址：/api/emotion/submit
 * 请求方式：POST
 * 参数（body）：dataType（String）、content（String）、timestamp（Long）
 * 错误码：400（参数错误）、500（AI分析失败）、1001（Demo专用）
 */
router.post('/submit', async (req, res) => {
  try {
    const { dataType, content, timestamp } = req.body
    const userId = getCurrentUserId(req)

    // 参数验证
    if (!dataType || !content) {
      return send(res, 400, null, '参数错误：缺少dataType或content')
    }

    if (!['text', 'voice', 'behavior'].includes(dataType)) {
      return send(res, 400, null, '参数错误：dataType必须是text/voice/behavior之一')
    }

    // 调用AI分析（失败时降级到本地启发式分析，保证功能可用）
    const aiResult = await emotionAnalyzeService.analyzeEmotion(content, dataType)
    let analysis
    if (aiResult && aiResult.success) {
      analysis = {
        emotionTag: aiResult.emotionTag,
        emotionScore: aiResult.emotionScore,
        analysis: aiResult.analysis
      }
    } else {
      analysis = localAnalyzeEmotion(content)
      console.warn('Dify 分析不可用，已降级到本地分析:', aiResult?.error || '未知错误')
    }

    // 存储情绪档案
    const emotionRecord = {
      id: uuidv4(),
      userId,
      dataType,
      content,
      timestamp: timestamp || Date.now(),
      emotionTag: analysis.emotionTag,
      emotionScore: analysis.emotionScore,
      aiAnalysis: analysis.analysis,
      createdAt: new Date().toISOString()
    }

    // 检查是否需要预警（在持久化前计算，确保 alertInfo 一并写入文件）
    const alertResult = await alertService.checkAndAlert(emotionRecord, userId)
    if (alertResult && alertResult.needAlert) {
      emotionRecord.alertInfo = alertResult
    }

    const emotions = JSON.parse(fs.readFileSync(EMOTION_FILE, 'utf-8') || '[]')
    emotions.push(emotionRecord)
    fs.writeFileSync(EMOTION_FILE, JSON.stringify(emotions, null, 2), 'utf-8')

    return send(res, 200, emotionRecord, '情绪数据提交成功')
  } catch (error) {
    console.error('情绪数据提交错误:', error)
    return send(res, 500, null, '服务器错误：' + error.message)
  }
})

/**
 * 情绪数据查询接口
 * 请求地址：/api/emotion/history
 * 请求方式：GET
 * 参数：startTime（Long）、endTime（Long）、userId（可选，模块3/模块4调用时可指定）
 * 共享模块：模块3（内容推荐）、模块4（报告生成）
 * 
 * 使用说明：
 * - 模块3/模块4可以调用此接口获取用户情绪历史数据
 * - 如果不指定userId，默认使用当前登录用户
 * - 支持时间范围查询
 */
router.get('/history', (req, res) => {
  try {
    // 支持模块3/模块4指定userId查询
    const requestedUserId = req.query.userId
    const userId = requestedUserId || getCurrentUserId(req)
    const { startTime, endTime } = req.query

    // 从文件读取真实历史数据
    const emotions = JSON.parse(fs.readFileSync(EMOTION_FILE, 'utf-8') || '[]')
    let userEmotions = emotions.filter(e => e.userId === userId)

    // 时间范围过滤
    if (startTime) {
      userEmotions = userEmotions.filter(e => e.timestamp >= parseInt(startTime))
    }
    if (endTime) {
      userEmotions = userEmotions.filter(e => e.timestamp <= parseInt(endTime))
    }

    // 按时间倒序排列
    userEmotions.sort((a, b) => b.timestamp - a.timestamp)

    // 返回格式化的数据，便于模块3/模块4使用
    const formattedData = userEmotions.map(record => ({
      id: record.id,
      userId: record.userId,
      dataType: record.dataType,
      content: record.content,
      timestamp: record.timestamp,
      emotionTag: record.emotionTag,
      emotionScore: record.emotionScore,
      aiAnalysis: record.aiAnalysis,
      alertInfo: record.alertInfo || null,
      createdAt: record.createdAt
    }))

    return send(res, 200, formattedData, '情绪历史查询成功')
  } catch (error) {
    console.error('情绪历史查询错误:', error)
    return send(res, 500, null, '服务器错误：' + error.message)
  }
})

module.exports = router



