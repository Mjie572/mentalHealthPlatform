/**
 * 成员D：个性化心理方案与数据模块 API
 * 包含dify API调用功能
 */

import request from './request'

// 获取个性化方案
export const getPersonalizedPlan = (params) => {
  return request({
    url: '/personalized/plan',
    method: 'get',
    params
  })
}

// 获取数据报告
export const getDataReport = (params) => {
  return request({
    url: '/personalized/report',
    method: 'get',
    params
  })
}

// Dify API调用 - 生成个性化TodoList
export const generatePersonalizedTodo = (data) => {
  return request({
    url: '/personalized/todo',
    method: 'post',
    data
  })
}

// 执行 Dify 工作流（经后端代理，避免在前端暴露 API Key）
// Report.vue 调用：executeDifyWorkflow(workflowId, inputs, config)，期望返回 { code, data: { report } }
export const executeDifyWorkflow = (workflowId, inputs = {}, config = {}) => {
  return request({
    url: '/personalized/workflow',
    method: 'post',
    data: { workflowId, inputs, config }
  })
}

