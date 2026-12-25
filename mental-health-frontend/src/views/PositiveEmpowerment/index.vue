<template>
  <div class="module-positive">
    <div class="module-header">
      <h2 class="module-title">积极情绪赋能</h2>
      <p class="module-desc">通过正向内容与感恩日记，培养积极心态</p>
    </div>

    <div class="function-list">
      <div
        class="function-item"
        @click="$router.push('/positive/content')"
      >
        <div class="function-icon">📰</div>
        <div class="function-content">
          <h3 class="function-title">内容推送</h3>
          <p class="function-desc">每日精选正向内容，赋能好心情</p>
        </div>
        <span class="function-arrow">›</span>
      </div>

      <div
        class="function-item"
        @click="$router.push('/positive/diary')"
      >
        <div class="function-icon">📔</div>
        <div class="function-content">
          <h3 class="function-title">感恩日记</h3>
          <p class="function-desc">记录每日小确幸，积累感恩能量</p>
        </div>
        <span class="function-arrow">›</span>
      </div>
    </div>
  </div>
</template>

<script setup>
// 积极情绪赋能模块首页
</script>

<style scoped>
.module-positive {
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
  background: var(--accent-light);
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

