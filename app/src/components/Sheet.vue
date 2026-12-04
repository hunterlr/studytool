<template>
  <view v-if="visible" class="sheet-wrap">
    <view class="mask" @tap="$emit('close')"></view>
    <view class="sheet">
      <view class="st">{{ title }}</view>
      <slot></slot>
      <view class="cancel" @tap="$emit('close')">取消</view>
    </view>
  </view>
</template>

<script setup>
defineProps({
  visible: Boolean,
  title: { type: String, default: '' },
})
defineEmits(['close'])
</script>

<style lang="scss" scoped>
.sheet-wrap {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  z-index: 60;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}
.mask {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  background: rgba(24, 28, 36, 0.4);
}
.sheet {
  position: relative;
  background: #fff;
  border-radius: 36rpx 36rpx 0 0;
  padding-top: 16rpx;
  padding-bottom: env(safe-area-inset-bottom);
}
.st {
  text-align: center;
  font-size: 30rpx;
  font-weight: 700;
  padding: 16rpx 0 12rpx;
}
.cancel {
  border-top: 1rpx solid var(--c-line);
  text-align: center;
  padding: 28rpx;
  font-size: 29rpx;
  color: var(--c-sub);
}
</style>
