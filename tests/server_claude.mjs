// Checks the owner's-key route of the server function with a stand-in for Anthropic.
process.env.APP_TOKEN = 'x'.repeat(32); process.env.APP_SRC = 'https://raw.githubusercontent.com/a/b/' + '0'.repeat(40) + '/app';
let seen = null;
globalThis.fetch = async (url, o) => {
  if (String(url).startsWith('https://api.anthropic.com')) {
    seen = { url, headers: o.headers, body: JSON.parse(o.body) };
    if (o.headers['x-api-key'].endsWith('BAD')) return new Response('{"type":"error","error":{"type":"authentication_error"}}', { status: 401 });
    if (!seen.body.stream) return new Response('{"content":[{"type":"text","text":"OK"}]}');
    const ev = (o) => `event: x\ndata: ${JSON.stringify(o)}\n\n`;
    const body = ev({ type: 'message_start' }) + ev({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Hello ' } }) + ev({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Boss.' } }) + ev({ type: 'message_stop' });
    const enc = new TextEncoder(); const parts = [body.slice(0, 50), body.slice(50, 120), body.slice(120)];
    return new Response(new ReadableStream({ start(c) { parts.forEach((p) => c.enqueue(enc.encode(p))); c.close(); } }));
  }
  return new Response('nope', { status: 404 });
};
const mod = (await import('../neon/boot/index.mjs')).default;
const H = { 'x-app-token': process.env.APP_TOKEN, 'content-type': 'application/json' };
const key = 'sk-ant-api03-' + 'a'.repeat(40);
let r = await mod.fetch(new Request('https://h/api/chat', { method: 'POST', headers: { ...H, 'x-anthropic-key': key }, body: JSON.stringify({ system: 'sys', fast: true, stream: true, messages: [{ role: 'assistant', content: 'hi' }, { role: 'user', content: 'a' }, { role: 'user', content: 'b' }] }) }));
const t = await r.text();
const ok = (c, m) => { if (!c) { console.log('FAIL', m); process.exit(1); } console.log('ok', m); };
ok(r.headers.get('content-type') === 'text/event-stream', 'streams');
ok(t.includes('"content":"Hello "') && t.includes('"content":"Boss."') && t.includes('[DONE]'), 'translates to the app’s stream format');
ok(seen.body.model === 'claude-haiku-5-5' && seen.body.max_tokens === 500, 'voice turns use the fast model');
ok(seen.body.messages.length === 1 && seen.body.messages[0].content === 'a\n\nb', 'starts with the owner and merges turns');
ok(seen.headers['x-api-key'] === key && seen.body.system[0].cache_control, 'sends the key and caches the instructions');
r = await mod.fetch(new Request('https://h/api/chat', { method: 'POST', headers: { ...H, 'x-anthropic-key': key }, body: JSON.stringify({ model: 'claude-opus-5-5', messages: [{ role: 'user', content: 'a' }] }) })); await r.text();
ok(seen.body.model === 'claude-opus-5-5', 'typed turns use the chosen model');
r = await mod.fetch(new Request('https://h/api/keytest', { method: 'POST', headers: { ...H, 'x-anthropic-key': key } })); ok((await r.json()).ok === true, 'key test passes');
r = await mod.fetch(new Request('https://h/api/keytest', { method: 'POST', headers: { ...H, 'x-anthropic-key': 'sk-ant-api03-' + 'a'.repeat(37) + 'BAD' } })); ok((await r.json()).error === 'ai_key_invalid', 'bad key reported');
r = await mod.fetch(new Request('https://h/api/keytest', { method: 'POST', headers: { 'x-anthropic-key': key } })); ok(r.status === 401, 'needs the app’s own access token');
console.log('server ok');
