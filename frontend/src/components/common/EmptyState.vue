<script setup>
defineProps({
  icon: { type: String, default: '🌸' },
  text: { type: String, default: '这里还什么都没有' },
  hint: { type: String, default: '' },
});
</script>

<template>
  <div class="empty">
    <div class="icon">{{ icon }}</div>
    <p class="text">{{ text }}</p>
    <p v-if="hint" class="hint">{{ hint }}</p>
    <slot />
  </div>
</template>

<style scoped>
.empty {
  text-align: center;
  padding: 50px 20px;
  color: var(--text-light);
}
.icon {
  font-size: 46px;
  margin-bottom: 12px;
}
.text {
  font-size: 15px;
  color: var(--text-secondary);
}
.hint {
  font-size: 13px;
  margin-top: 4px;
}
</style>
