<template>
  <div class="module-emotion">
    <div class="module-header">
      <h2 class="module-title">AI情绪监控与预警</h2>
      <p class="module-desc">记录情绪、追踪变化，及时发现心理预警信号</p>
    </div>

    <div class="function-list">
      <div
        class="function-item"
        @click="$router.push('/emotion/collect')"
      >
        <div class="function-icon">📝</div>
        <div class="function-content">
          <h3 class="function-title">情绪采集入口</h3>
          <p class="function-desc">记录当下情绪，获取 AI 分析与建议</p>
        </div>
        <span class="function-arrow">›</span>
      </div>

      <div
        class="function-item"
        @click="$router.push('/emotion/archive')"
      >
        <div class="function-icon">📊</div>
        <div class="function-content">
          <h3 class="function-title">情绪档案可视化</h3>
          <p class="function-desc">按时间范围查看历史情绪记录与趋势</p>
        </div>
        <span class="function-arrow">›</span>
      </div>

      <div
        class="function-item"
        @click="$router.push('/emotion/alert')"
      >
        <div class="function-icon">⚠️</div>
        <div class="function-content">
          <h3 class="function-title">预警通知</h3>
          <p class="function-desc">查看重度情绪预警与咨询师推荐</p>
        </div>
        <span class="function-arrow">›</span>
      </div>
    </div>
  </div>
</template>

<script setup>
// AI情绪监控与预警模块首页
</script>

<style scoped>
.module-emotion {
  max-width: 1200px;
  margin: 0 auto;
}

.module-header {
  margin-bottom: 32px;
}

.module-title {
  font-size: 28px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 8px;
}

.module-desc {
  font-size: 14px;
  color: var(--text-secondary);
}

.function-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-bottom: 32px;
}

.function-item {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px;
  background: #fff;
  border-radius: var(--border-radius-lg);
  box-shadow: var(--shadow-sm);
  cursor: pointer;
  transition: all var(--transition-base);
}

.function-item:hover {
  box-shadow: var(--shadow-md);
  transform: translateX(4px);
}

.function-icon {
  font-size: 36px;
  width: 60px;
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--primary-light);
  border-radius: var(--border-radius-md);
}

.function-content {
  flex: 1;
}

.function-title {
  font-size: 18px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 4px;
}

.function-desc {
  font-size: 14px;
  color: var(--text-secondary);
}

.function-arrow {
  font-size: 24px;
  color: var(--text-secondary);
}
</style>

