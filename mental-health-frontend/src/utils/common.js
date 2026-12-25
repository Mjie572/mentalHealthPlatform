/**
 * 全局共享变量定义（前端）
 * 所有模块必须引用此文件，禁止重复定义
 */

/**
 * 当前用户ID
 * 类型：String
 * 默认值：""
 * 使用场景：数据隔离（情绪档案等关联用户ID）
 * 注意：登录态以 localStorage 为准；请求拦截器会自动注入 x-user-id 请求头
 */
export let currentUserId = localStorage.getItem('currentUserId') || sessionStorage.getItem('currentUserId') || ''

/**
 * 用户角色
 * 类型：String
 * 默认值："user"
 * 使用场景：权限控制（管理员/用户/咨询师）
 */
export let userRole = localStorage.getItem('userRole') || sessionStorage.getItem('userRole') || 'user'

/**
 * 系统配置
 * 类型：Object
 */
export const systemConfig = {
  debug: false,
  timeout: 30000
}

/**
 * 统一情绪分类标准
 * 类型：Array
 */
export const emotionCommonTags = ['愉悦', '焦虑', '平静', '烦躁', '低落']

/**
 * 更新当前用户ID
 * @param {String} userId - 用户ID
 */
export const setCurrentUserId = (userId) => {
  currentUserId = userId || ''
  localStorage.setItem('currentUserId', currentUserId)
  sessionStorage.setItem('currentUserId', currentUserId)
}

/**
 * 更新用户角色
 * @param {String} role - 用户角色
 */
export const setUserRole = (role) => {
  userRole = role || 'user'
  localStorage.setItem('userRole', userRole)
  sessionStorage.setItem('userRole', userRole)
}
