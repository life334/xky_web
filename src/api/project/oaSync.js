import request from '@/utils/request'

export function getOaSyncStatus() {
  return request({ url: '/project/oa-sync/status', method: 'get' })
}

export function getOaSyncBatches(query) {
  return request({ url: '/project/oa-sync/batches', method: 'get', params: query })
}

export function testOaConnection() {
  return request({ url: '/project/oa-sync/test', method: 'post', timeout: 120000 })
}

export function triggerOaSync(query) {
  return request({ url: '/project/oa-sync/trigger', method: 'post', params: query, timeout: 600000 })
}

export function getOaSyncItems(query) {
  return request({ url: '/project/oa-sync/items', method: 'get', params: query })
}

export function getOaCategoryMappings() {
  return request({ url: '/project/oa-sync/category-mappings', method: 'get' })
}

export function saveOaCategoryMapping(data) {
  return request({ url: '/project/oa-sync/category-mappings', method: 'post', data })
}

export function deleteOaCategoryMapping(id) {
  return request({ url: '/project/oa-sync/category-mappings/' + id, method: 'delete' })
}

export function backfillOaCategories() {
  return request({ url: '/project/oa-sync/backfill-categories', method: 'post', timeout: 120000 })
}
