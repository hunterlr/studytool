<template>
  <view v-if="visible" class="dlg-wrap">
    <view class="mask"></view>
    <view class="dlg">
      <text class="tt">{{ title }}</text>
      <text class="tx">{{ text }}</text>
      <view class="acts">
        <view class="act" @tap="$emit('cancel')">{{ cancelText }}</view>
        <view class="act" :class="{ danger }" @tap="$emit('confirm')">{{ confirmText }}</view>
      </view>
    </view>
  </view>
</template>

<script setup>
defineProps({
  visible: Boolean,
  title: { type: String, default: '' },
  text: { type: String, default: '' },
  confirmText: { type: String, default: '确定' },
  cancelText: { type: String, default: '取消' },
  danger: { type: Boolean, default: false },
})
defineEmits(['cancel', 'confirm'])
</script>

<style lang="scss" scoped>
.dlg-wrap {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  z-index: 70;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 72rpx;
}
.mask {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  background: rgba(24, 28, 36, 0.4);
}
.dlg {
  position: relative;
  width: 100%;
  background: #fff;
  border-radius: 32rpx;
  padding: 40rpx 32rpx 0;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.tt {
  font-size: 32rpx;
  font-weight: 700;
  margin-bottom: 16rpx;
}
.tx {
  font-size: 26rpx;
  color: var(--c-sub);
  line-height: 1.75;
  text-align: center;
  margin-bottom: 32rpx;
}
.acts {
  display: flex;
  margin: 0 -32rpx;
  border-top: 1rpx solid var(--c-line);
  width: calc(100% + 64rpx);
}
.act {
  flex: 1;
  text-align: center;
  padding: 26rpx;
  font-size: 30rpx;
}
.act + .act {
  border-left: 1rpx solid var(--c-line);
}
.act.danger {
  color: var(--c-red);
  font-weight: 700;
}
</style>
