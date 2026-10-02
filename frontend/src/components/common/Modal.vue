<script setup>
defineProps({
  title: { type: String, default: '' },
  width: { type: String, default: '520px' },
});
const emit = defineEmits(['close']);
</script>

<template>
  <teleport to="body">
    <div class="modal-mask" @click.self="emit('close')">
      <div class="modal-box" :style="{ maxWidth: width }">
        <div class="modal-head">
          <h3>{{ title }}</h3>
          <button class="close" @click="emit('close')">✕</button>
        </div>
        <div class="modal-body">
          <slot />
        </div>
      </div>
    </div>
  </teleport>
</template>

<style scoped>
.modal-mask {
  position: fixed;
  inset: 0;
  background: rgba(74, 59, 50, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  padding: 16px;
}
.modal-box {
  background: #fff;
  border-radius: var(--radius);
  width: 100%;
  max-height: 88vh;
  display: flex;
  flex-direction: column;
  box-shadow: var(--shadow-lg);
}
.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px 0;
}
.modal-head h3 {
  font-size: 17px;
}
.close {
  background: none;
  font-size: 15px;
  color: var(--text-light);
  padding: 4px 8px;
  border-radius: 8px;
}
.close:hover {
  background: var(--bg-soft);
  color: var(--text);
}
.modal-body {
  padding: 16px 20px 20px;
  overflow-y: auto;
}
</style>
