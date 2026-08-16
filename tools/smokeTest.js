import crypto from 'crypto';

const base = process.env.API_BASE || 'http://localhost:4000';

function log(title, v){ console.log(`[${title}]`, typeof v === 'object' ? JSON.stringify(v) : v); }

async function req(path, opts={}){
  const res = await fetch(base+path, opts);
  const text = await res.text();
  let body = text;
  try { body = JSON.parse(text); } catch(e) {}
  return { res, body, headers: res.headers };
}

async function main(){
  console.log('Running smoke tests against', base);

  const h = await req('/health');
  log('health', h.body);
  if (!h.body || !h.body.ok) return process.exit(2);

  const email = `smoke+${Date.now()}@example.com`;
  const password = 'Password123!';

  const signup = await req('/auth/signup', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ email, password }) });
  log('signup.status', signup.res.status);
  console.log('signup.headers:', Array.from(signup.headers.entries()));
  console.log('signup.body:', signup.body);
  const setcookie = signup.headers.get('set-cookie') || '';
  if (!setcookie) { console.error('No set-cookie returned from signup — cookie-based auth required'); }

  // create a task
  const cookie = setcookie.split(';')[0];
  const createBoard = await req('/boards', { method: 'POST', headers: {'Content-Type':'application/json', 'cookie': cookie}, body: JSON.stringify({ title: 'Smoke Board', description: 'for smoke test' }) });
  if (createBoard.res.status !== 201) return process.exit(3);
  const board = createBoard.body;

  const create = await req(`/boards/${board._id}/tasks`, { method: 'POST', headers: {'Content-Type':'application/json', 'cookie': cookie}, body: JSON.stringify({ title: 'smoke task', description: 'from test' }) });
  log('createTask', create.res.status, create.body);
  if (create.res.status !== 201) return process.exit(3);

  const task = create.body;

  const list = await req(`/boards/${board._id}/tasks`, { headers: { cookie } });
  log('listTasks', list.res.status, Array.isArray(list.body) ? list.body.length : list.body);
  if (!Array.isArray(list.body)) return process.exit(4);

  const del = await req(`/boards/${board._id}/tasks/${task._id}`, { method: 'DELETE', headers: { cookie } });
  log('delete', del.res.status, del.body);

  const vapid = await req('/push/vapidPublicKey');
  log('vapid', vapid.res.status, vapid.body);

  console.log('Smoke tests completed successfully');
}

main().catch(err => { console.error(err); process.exit(1); });
