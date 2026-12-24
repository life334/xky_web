import request from '@/utils/request'

export function getOaSyncStatus() {
  return request({ url: '/project/oa-sync/status', method: 'get' })
}

export function testOaConnection() {
  return request({ url: '/project/oa-sync/test', method: 'post', timeout: 120000 })
}

export function triggerOaSync() {
  return request({ url: '/project/oa-sync/trigger', method: 'post', timeout: 600000 })
}

export function getOaSyncItems(query) {
  return request({ url: '/project/oa-sync/items', method: 'get', params: query })
}
