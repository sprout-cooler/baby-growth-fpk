<script setup>
const navs = [
  { path: '/timeline', icon: '🕰️', label: '时间轴' },
  { path: '/photos', icon: '📷', label: '照片' },
  { path: '/growth', icon: '📈', label: '成长曲线' },
  { path: '/milestones', icon: '⭐', label: '里程碑' },
  { path: '/reports', icon: '📊', label: '成长报告' },
  { path: '/knowledge', icon: '📚', label: '育儿知识' },
  { path: '/settings', icon: '⚙️', label: '设置' },
];
</script>

<template>
  <nav class="sidenav">
    <router-link v-for="n in navs" :key="n.path" :to="n.path" class="nav-item" active-class="active">
      <span class="icon">{{ n.icon }}</span>
      <span>{{ n.label }}</span>
    </router-link>
  </nav>
</template>

<style scoped>
.sidenav {
  width: var(--sidebar-w);
  padding: 14px 10px;
  background: #fffdfa;
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
  transition: all 0.15s;
}
.nav-item:hover {
  background: var(--bg-soft);
  color: var(--primary-dark);
}
.nav-item.active {
  background: linear-gradient(135deg, var(--primary-light), var(--primary));
  color: #fff;
  font-weight: 500;
}
.icon {
  font-size: 17px;
}
</style>
