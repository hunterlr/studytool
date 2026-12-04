<template>
  <view class="child-card" :class="{ on: active, wide }" @tap="$emit('tap')">
    <view v-if="active" class="ck">✓</view>
    <view class="av" :style="{ background: `linear-gradient(150deg, ${color}, ${light})` }">
      {{ child.nickname.slice(0, 1) }}
    </view>
    <text class="nm">{{ child.nickname }}</text>
    <text class="gd">{{ gradeLabel(child.grade) }} · {{ child.term }}</text>
  </view>
</template>

<script setup>
import { computed } from 'vue'
import { gradeLabel } from '../config/subjects'

const props = defineProps({
  child: { type: Object, required: true },
  color: { type: String, default: '#3b6ef5' },
  active: { type: Boolean, default: false },
  wide: { type: Boolean, default: false },
})
defineEmits(['tap'])

const light = computed(() => props.color + 'aa')
</script>

<style lang="scss" scoped>
.child-card {
  flex: none;
  width: 304rpx;
  background: #fff;
  border: 1rpx solid var(--c-line);
  border-radius: var(--radius-card);
  padding: 20rpx;
  position: relative;
  box-shadow: 0 8rpx 30rpx rgba(31, 42, 68, 0.06);
}
.child-card.on {
  border-color: #b9cdfb;
  background: linear-gradient(160deg, #f7faff, #eef4ff);
}
.child-card.wide {
  width: 100%;
}
.child-card.wide .av {
  width: 88rpx;
  height: 88rpx;
  border-radius: 26rpx;
  font-size: 34rpx;
}
.av {
  width: 76rpx;
  height: 76rpx;
  border-radius: 22rpx;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 30rpx;
  font-weight: 700;
  margin-bottom: 16rpx;
}
.nm {
  display: block;
  font-size: 29rpx;
  font-weight: 700;
  line-height: 1.3;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.gd {
  font-size: 23rpx;
  color: var(--c-sub);
}
.ck {
  position: absolute;
  right: 18rpx;
  top: 18rpx;
  width: 34rpx;
  height: 34rpx;
  border-radius: 50%;
  background: var(--c-blue);
  color: #fff;
  font-size: 22rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
