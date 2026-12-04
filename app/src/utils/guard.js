import { ref } from 'vue'
import { useSessionStore } from '../store/session'

export function isParent() {
  return useSessionStore().role === 'parent'
}

/** 写操作前再查一次：孩子身份点得进来，也不能落库 */
export function assertParent(message = '先切回家长身份') {
  if (isParent()) return true
  uni.showToast({ title: message, icon: 'none' })
  return false
}

/**
 * 家长页守卫：孩子身份进不来；真进来了整页换成占位并退回。
 * 页面用 allowed 控制内容渲染，不要只弹 toast 还继续渲染表单。
 */
export function useParentGuard() {
  const allowed = ref(true)
  const check = () => {
    allowed.value = isParent()
    if (!allowed.value) {
      uni.showToast({ title: '先切回家长身份', icon: 'none' })
      setTimeout(() => uni.navigateBack(), 600)
    }
    return allowed.value
  }
  return { allowed, check }
}

export function switchToParent() {
  const session = useSessionStore()
  if (session.role === 'parent') return
  if (session.hasPasscode) {
    uni.navigateTo({ url: '/pages/settings/passcode?mode=verify' })
    return
  }
  session.setRole('parent')
  uni.showToast({ title: '已切回家长', icon: 'none' })
}

/** 家长切到孩子身份：随便切，回来才要口令 */
export function switchToChild(childId) {
  const session = useSessionStore()
  if (childId) session.setChild(childId)
  session.setRole('child')
  uni.showToast({ title: '已切到孩子身份', icon: 'none' })
}