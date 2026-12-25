/**
 * 移除推理模型（如 DeepSeek）在回答中夹带的思考过程。
 * Dify 会把 Chatbot 应用的推理包在 <think>...</think> 内，并标注
 * <!--dify-deepseek-reasoning-->；这些内容绝不能展示给用户。
 * 仅在拿到完整文本后调用（流式请累积完整 answer 后再清理）。
 */
const stripReasoning = (text) => {
  if (text == null) return '';
  let s = String(text);
  // <think>...</think> 整块（含标签，跨多行、非贪婪）
  s = s.replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '');
  // 可能独立出现的 Dify 推理标记注释
  s = s.replace(/<!--dify-deepseek-reasoning-->/g, '');
  return s;
};

/**
 * 将 Markdown 文本清理为纯口语化纯文本。
 * 彻底移除标题、列表、代码块、引用、粗斜体、链接、表格等文档化排版符号，
 * 仅保留可读的正文内容，适配轻量对话场景。
 *
 * 供 server.js（心小理/心理顾问流式对话）、positiveController（鼓励语）、
 * emotionAnalyzeService（情绪分析 analysis）、personalizedRoutes（报告定性文案）复用，
 * 保证所有面向用户展示的 AI 文本均为纯文本、无 Markdown 排版。
 */
const stripMarkdownToPlainText = (md) => {
  if (md == null) return '';
  let text = String(md);
  // 围栏代码块 ```lang ... ``` → 仅保留代码内容
  text = text.replace(/```[a-zA-Z0-9_+-]*\n?([\s\S]*?)```/g, '$1');
  // 行内代码 `code` → code
  text = text.replace(/`+([^`]+)`+/g, '$1');
  // 图片 ![alt](url) → alt；链接 [text](url) → text
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  // 标题 # ~ ###### → 仅保留文字
  text = text.replace(/^\s{0,3}#{1,6}\s+/gm, '');
  // 引用 > 前缀
  text = text.replace(/^\s{0,3}>\s?/gm, '');
  // 粗体 **x** / __x__，再斜体 *x* / _x_，再删除线 ~~x~~
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1');
  text = text.replace(/__([^_]+)__/g, '$1');
  text = text.replace(/~~([^~]+)~~/g, '$1');
  text = text.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1$2');
  text = text.replace(/(^|[^_])_([^_\n]+)_(?!_)/g, '$1$2');
  // 任务列表 [ ] / [x] 标记
  text = text.replace(/^\s*\[([ xX])\]\s+/gm, '');
  // 无序列表前缀 - / * / +
  text = text.replace(/^\s*[-*+]\s+/gm, '');
  // 有序列表前缀 1. / 2)
  text = text.replace(/^\s*\d+[.)]\s+/gm, '');
  // 水平分割线 --- / *** / ___
  text = text.replace(/^\s*([-*_])\s*(\1\s*){2,}$/gm, '');
  // 表格分隔行 |:---:|
  text = text.replace(/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/gm, '');
  // 表格单元格竖线 → 空格
  text = text.replace(/^\s*\|/gm, '').replace(/\|\s*$/gm, '').replace(/\|/g, ' ');
  // 连续 3 个以上换行压缩为 2 个
  text = text.replace(/\n{3,}/g, '\n\n');
  // 行尾多余空格
  text = text.replace(/[ \t]+$/gm, '');
  return text.trim();
};

// 计算 s 末尾中等于 tag 的某个真前缀（非空、且非完整 tag）的最长长度，
// 用于在 chunk 边界把可能被截断的标签片段带到下一 chunk 再判断。
const prefixTailLen = (s, tag) => {
  const max = Math.min(tag.length - 1, s.length);
  for (let len = max; len > 0; len--) {
    if (s.slice(-len) === tag.slice(0, len)) return len;
  }
  return 0;
};

const THINK_OPEN = '<think';
const THINK_CLOSE = '</think>';

/**
 * 流式场景下逐 chunk 过滤 <think> 推理块。
 * 推理块可能被拆到多个 SSE chunk 中（如本 chunk 只有 <think 开头、
 * 下一 chunk 才有 </think> 结尾，甚至标签本身被切成 < / think 多段），
 * 因此用带状态的闭包跨 chunk 跟踪：进入 <think> 后丢弃后续内容，
 * 直到遇到 </think> 闭合再恢复转发；chunk 边界处不完整的标签前缀会被
 * 携带到下一 chunk 拼接后再判断，避免 < 与 think 被切分时泄漏。
 * 调用方在每个连接开始时 new 一个，把每个 answer chunk 传入即可。
 */
const createStreamingReasoningFilter = () => {
  let inThink = false;
  let carry = ''; // 上一 chunk 末尾疑似不完整标签的片段
  return (chunk) => {
    if (chunk == null) return '';
    let s = carry + String(chunk);
    carry = '';
    let out = '';
    let i = 0;
    while (i < s.length) {
      if (!inThink) {
        const open = s.indexOf('<think', i);
        if (open === -1) { out += s.slice(i); break; } // 无开标签，剩余都是正常内容
        out += s.slice(i, open); // 保留 <think 之前的正常内容
        const close = s.indexOf('</think>', open);
        if (close !== -1) {
          i = close + THINK_CLOSE.length; // 本 chunk 内闭合，跳过整块，继续处理后续
          continue;
        }
        inThink = true; // 只有开头，后续 chunk 继续丢弃
        i = s.length;
        break;
      } else {
        const close = s.indexOf('</think>', i);
        if (close === -1) { i = s.length; break; } // 仍在推理块内，丢弃本 chunk 剩余
        i = close + THINK_CLOSE.length;
        inThink = false; // 闭合，恢复正常转发，继续处理后续内容
      }
    }
    // 处理 chunk 边界可能截断的标签：把末尾疑似标签前缀带到下一 chunk
    if (!inThink) {
      // 正常输出侧：out 末尾可能是 <think 或 </think 的前缀
      const tail = Math.max(prefixTailLen(out, THINK_OPEN), prefixTailLen(out, THINK_CLOSE));
      if (tail > 0) { carry = out.slice(-tail); out = out.slice(0, -tail); }
    } else {
      // 推理块内：s 末尾可能是 </think 的前缀，需携带以便下一 chunk 闭合
      const tail = prefixTailLen(s, THINK_CLOSE);
      if (tail > carry.length) carry = s.slice(-tail);
    }
    // 兜底：移除可能残留的 Dify 推理标记注释
    out = out.replace(/<!--dify-deepseek-reasoning-->/g, '');
    return out;
  };
};

module.exports = {
  stripMarkdownToPlainText,
  // 短别名，便于在各模块中使用
  stripMarkdown: stripMarkdownToPlainText,
  stripReasoning,
  createStreamingReasoningFilter
};
