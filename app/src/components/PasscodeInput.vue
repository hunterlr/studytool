<template>
  <view class="pin" @tap="focus">
    <view v-for="i in 4" :key="i" class="box" :class="{ filled: value.length >= i, cur: focused && value.length === i - 1 }">
      {{ value.length >= i ? '●' : '' }}
    </view>
    <input
      class="hidden"
      type="number"
      :maxlength="4"
      :value="value"
      :focus="focused"
      @input="onInput"
      @blur="focused = false"
    />
  </view>
</template>

<script setup>
import { ref, watch } from 'vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
})
const emit = defineEmits(['update:modelValue', 'complete'])

const value = ref(props.modelValue)
const focused = ref(true)

watch(
  () => props.modelValue,
  (v) => {
    value.value = v
  },
)

function focus() {
  focused.value = true
}

function onInput(e) {
  const digits = String(e.detail.value || '').replace(/\D/g, '').slice(0, 4)
  value.value = digits
  emit('update:modelValue', digits)
  if (digits.length === 4) emit('complete', digits)
}

defineExpose({ focus })
</script>

<style lang="scss" scoped>
.pin {
  display: flex;
  gap: 18rpx;
  justify-content: center;
  margin: 32rpx 0 12rpx;
  position: relative;
}
.box {
  width: 88rpx;
  height: 104rpx;
  border: 1rpx solid var(--c-line);
  border-radius: 22rpx;
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 36rpx;
  color: var(--c-ink);
}
.box.filled {
  border-color: #b9cdfb;
  background: #f3f7ff;
}
.box.cur {
  border-color: var(--c-blue);
}
.hidden {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
}
</style>
