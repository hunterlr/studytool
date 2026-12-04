<script>
import { onLaunch } from '@dcloudio/uni-app'
import { useSessionStore } from './store/session'
import { useFamilyStore } from './store/family'

export default {
  async onLaunch() {
    const session = useSessionStore()
    session.restore()
    try {
      await session.ensureLogin()
      await useFamilyStore().load()
    } catch (err) {
      // 网络失败不阻塞进入页面，各页 onShow 会再拉一次
      console.warn('启动时拉取失败：', err?.message || err)
    }
  },
}
</script>

<style lang="scss">
@import './styles/tokens.scss';

/* 全面屏底部安全区：固定底栏、浮动按钮、吸底汇总条都要抬起来 */
.page .footbar {
  padding-bottom: calc(32rpx + env(safe-area-inset-bottom)) !important;
}
.page .fab {
  bottom: calc(44rpx + env(safe-area-inset-bottom)) !important;
}
.page .sum {
  bottom: calc(32rpx + env(safe-area-inset-bottom)) !important;
}
</style>
