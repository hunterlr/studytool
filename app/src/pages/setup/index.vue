<template>
  <view class="page setup">
    <AppBar title="开始" :back="false" />
    <view class="body">
      <EmptyState text="先把孩子加进来。" :action="busy ? '正在准备…' : '开始'" @action="start" />
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import AppBar from '../../components/AppBar.vue'
import EmptyState from '../../components/EmptyState.vue'
import { useFamilyStore } from '../../store/family'

const family = useFamilyStore()
const busy = ref(false)

async function start() {
  if (busy.value) return
  busy.value = true
  try {
    await family.create()
    uni.navigateTo({ url: '/pages/child/edit?mode=first' })
  } catch (err) {
    uni.showToast({ title: err.message || '网络不太好，请再试一次', icon: 'none' })
  } finally {
    busy.value = false
  }
}
</script>

<style lang="scss" scoped>
.setup {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}
.body {
  flex: 1;
  display: flex;
  flex-direction: column;
}
</style>
