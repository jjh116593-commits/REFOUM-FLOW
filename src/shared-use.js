// REFOUM_SHARED_FIX10 · REFOUM_DELIVERY_FIX11
let sharedDeliveryRows = new Map();
let sharedDeliveryAttemptAt = -Infinity;
let sharedDeliverySuccessAt = null;
let sharedDeliveryFailed = false;
let sharedDeliveryOwner = '';
let sharedDeliveryEpoch = null;
let sharedDeliveryBusy = false;

function sharedCallStatus(queue) {
  if (!queue.lastCalledAt) return '아직 호출하지 않음';
  const response = queue.callResponse;
  if (response?.calledAt === queue.lastCalledAt) {
    return response.status === 'acknowledged' ? '직원 확인' : FLOW.callLabel(queue);
  }
  if (sharedDeliveryOwner === currentUser?.id && sharedDeliveryEpoch === sessionEpoch) {
    const expired = sharedDeliverySuccessAt !== null && Date.now()-sharedDeliverySuccessAt >= 15000;
    if (sharedDeliveryFailed || expired) return '서버 접수 · 수신 상태 확인 불가';
    if (sharedDeliveryRows.get(queue.id) === queue.lastCalledAt) return '수신기에 도착 · 직원 확인 전';
  }
  return now()-queue.lastCalledAt > 10000 ? '서버 접수 · 수신 미확인' : '서버 접수';
}

function paintSharedDelivery() {
  const badges = document.querySelectorAll('[data-shared-call-status]');
  if (!badges.length) return;
  const queues = new Map(state.queue.map(row=>[row.id,row]));
  for (const badge of badges) {
    const queue = queues.get(badge.dataset.sharedCallStatus);
    if (!queue || queue.status !== 'waiting') continue;
    const label = sharedCallStatus(queue);
    if (badge.textContent !== label) badge.textContent = label;
  }
}

async function pollSharedDelivery() {
  if (IS_TRAINING || config.mode !== 'local-secure' || !currentUser || !userCan('view') || !userCan('call')) return;
  const owner = currentUser.id, epoch = sessionEpoch;
  if (owner !== sharedDeliveryOwner || epoch !== sharedDeliveryEpoch) {
    sharedDeliveryOwner = owner;
    sharedDeliveryEpoch = epoch;
    sharedDeliveryAttemptAt = -Infinity;
    sharedDeliverySuccessAt = null;
    sharedDeliveryFailed = false;
    sharedDeliveryRows.clear();
  }
  paintSharedDelivery();
  if (sharedDeliveryBusy || Date.now()-sharedDeliveryAttemptAt < 5000 ||
      !state.queue.some(q=>q.status==='waiting'&&q.lastCalledAt&&now()-q.lastCalledAt<600000)) return;
  sharedDeliveryBusy = true;
  sharedDeliveryAttemptAt = Date.now();
  try {
    const data = await api('/api/queue/delivery');
    if (epoch !== sessionEpoch || currentUser?.id !== owner) return;
    if (!Array.isArray(data?.rows)) throw Error('수신 상태 응답 형식 오류');
    sharedDeliveryRows = new Map(data.rows.filter(row=>row.received).map(row=>[row.id,row.calledAt]));
    sharedDeliverySuccessAt = Date.now();
    sharedDeliveryFailed = false;
    paintSharedDelivery();
  } catch {
    if (epoch === sessionEpoch && currentUser?.id === owner) {
      sharedDeliveryRows.clear();
      sharedDeliveryFailed = true;
      paintSharedDelivery();
    }
  } finally {
    sharedDeliveryBusy = false;
  }
}
