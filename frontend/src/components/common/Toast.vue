<script setup>
import { useToast } from '../../utils/toast';

const { toasts } = useToast();
const icons = { success: '✅', error: '⚠️', info: '💡' };
</script>

<template>
  <teleport to="body">
    <div class="toast-wrap">
      <transition-group name="toast">
        <div v-for="t in toasts" :key="t.id" class="toast" :class="t.type">
          <span class="t-icon">{{ icons[t.type] }}</span>
          <span>{{ t.message }}</span>
        </div>
      </transition-group>
    </div>
  </teleport>
</template>

<style scoped>
.toast-wrap {
  position: fixed;
  top: 68px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 200;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  pointer-events: none;
}
.toast {
  display: flex;
  align-items: center;
  gap: 8px;
  background: rgba(74, 59, 50, 0.92);
  color: #fff;
  padding: 9px 18px;
  border-radius: 999px;
  font-size: 14px;
  box-shadow: var(--shadow-lg);
  max-width: 86vw;
}
.toast.error {
  background: rgba(214, 96, 86, 0.95);
}
.toast.success {
  background: rgba(105, 160, 105, 0.95);
}
.toast-enter-active,
.toast-leave-active {
  transition: all 0.25s ease;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}
</style>
