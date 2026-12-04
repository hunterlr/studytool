import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // 两个测试文件共用 studytool_test，串行跑，避免互相清表
    fileParallelism: false,
    hookTimeout: 30000,
  },
})
