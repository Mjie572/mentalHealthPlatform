<template>
  <div class="module-personalized">
    <div class="module-header">
      <h2 class="module-title">个性化心理方案与数据</h2>
      <p class="module-desc">基于真实心理数据，生成专属方案与可视化报告</p>
    </div>

    <div class="function-list">
      <div
        class="function-item"
        @click="$router.push('/personalized/plan')"
      >
        <div class="function-icon">📋</div>
        <div class="function-content">
          <h3 class="function-title">个性化方案</h3>
          <p class="function-desc">获取专属心理健康建议与今日任务</p>
        </div>
        <span class="function-arrow">›</span>
      </div>

      <div
        class="function-item"
        @click="$router.push('/personalized/report')"
      >
        <div class="function-icon">📊</div>
        <div class="function-content">
          <h3 class="function-title">数据报告</h3>
          <p class="function-desc">查看情绪趋势、压力指数与干预效果报告</p>
        </div>
        <span class="function-arrow">›</span>
      </div>
    </div>
  </div>
</template>

<script setup>
// 个性化心理方案与数据模块首页
</script>

<style scoped>
.module-personalized {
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
  background: #e6f7ff;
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

