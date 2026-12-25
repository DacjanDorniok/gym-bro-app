(async () => { // test data on a phone-only account; rest times are short so the test does not take long
  const uid = localStorage.getItem('gb-local-session');
  const db = await new Promise((r, j) => { const q = indexedDB.open('gymbro-' + uid); q.onsuccess = () => r(q.result); q.onerror = j; });
  const now = new Date().toISOString(); const sets = (n, w, r) => Array.from({ length: n }, () => ({ w, r }));
  const plan = { name: 'Pull Day', description: '', days: [0, 1, 2, 3, 4, 5, 6], rest: 90, createdAt: now, items: [
    { exerciseId: 'ex-deadlift', sets: sets(2, 130, 5), rest: 25 }, { exerciseId: 'ex-pull-up', sets: sets(2, 10, 8), rest: 300 }, { exerciseId: 'ex-barbell-row', sets: sets(1, 70, 8) }] };
  const t = db.transaction('records', 'readwrite'); t.objectStore('records').put({ id: 'p-t', kind: 'plan', data: plan, updated_at: now, dirty: 0 });
  await new Promise((r) => (t.oncomplete = r)); db.close(); location.reload(); return 'seeded';
})()
