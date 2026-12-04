/** 按用户限流：带 token 的请求按 token 分桶，没有 token 的按 IP 分桶 */
export function userRate(max, timeWindow = '1 minute') {
  return {
    config: {
      rateLimit: {
        max,
        timeWindow,
        keyGenerator: (request) => request.headers.authorization || request.ip,
      },
    },
  }
}