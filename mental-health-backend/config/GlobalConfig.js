/**
 * 全局共享变量定义（后端）
 * 所有模块必须引用此文件，禁止重复定义
 * 标注依赖关系，便于团队协作
 */

/**
 * 当前用户ID
 * 类型：String
 * 默认值：""
 * 使用场景：数据隔离（情绪档案等关联用户ID）
 * 定义位置：前端store/后端session
 */
let currentUserId = ''

/**
 * 用户角色
 * 类型：String
 * 默认值："user"
 * 使用场景：权限控制（管理员/用户/咨询师）
 * 定义位置：前端store/后端数据库
 */
let userRole = 'user'

/**
 * 系统配置
 * 类型：Object
 * 默认值：{debug: false, timeout: 30000}
 * 使用场景：系统配置
 * 定义位置：前端config/后端application.yml
 */
const systemConfig = {
  debug: false,
  timeout: 30000 // 增加超时时间以支持Dify API调用
}

/**
 * 统一情绪分类标准
 * 类型：Array
 * 默认值：["愉悦","焦虑","平静","烦躁","低落"]
 * 使用场景：统一情绪分类标准
 * 定义位置：前端store/后端枚举类
 */
const emotionCommonTags = ['愉悦', '焦虑', '平静', '烦躁', '低落']

/**
 * 咨询师目录（静态配置，后续可迁移至数据库）
 * 类型：Array
 * 使用场景：情绪预警时按情绪标签自动匹配咨询师
 */
const consultantList = [
  {
    id: 'C001',
    name: '林静怡',
    tag: ['焦虑', '低落']
  },
  {
    id: 'C002',
    name: '陈志远',
    tag: ['烦躁', '抑郁']
  }
]

/**
 * 错误码定义
 */
const ErrorCode = {
  SUCCESS: 200,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
  INTERNAL_ERROR: 500,
  DEMO_NOT_SUPPORTED: 1001 // Demo专用错误码
}

module.exports = {
  getCurrentUserId: () => currentUserId,
  setCurrentUserId: (userId) => { currentUserId = userId || '' },
  getUserRole: () => userRole,
  setUserRole: (role) => { userRole = role || 'user' },
  systemConfig,
  emotionCommonTags,
  consultantList,
  ErrorCode
}



