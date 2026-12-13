(function (Scratch) {
'use strict';
if (!Scratch.extensions.unsandboxed) {
throw new Error('CYSCRHUB AI 扩展需要无沙箱模式运行（TurboWarp / CYSCRHUB）。');
}
const ArgumentType = Scratch.ArgumentType;
const BlockType = Scratch.BlockType;
const DEFAULT_CONTEXT = 8192;
const DEFAULT_TIMEOUT = 60000;
const MIN_TIMEOUT = 1000;
const MAX_ERROR_BODY = 500;
const ICON_URI = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMDAgMTAwIj48cGF0aCBkPSJNIDE1IDgwIEwgMzUgMjUgTCA1NSA4MCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjM0I4MkY2IiBzdHJva2Utd2lkdGg9IjEwIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiLz48cGF0aCBkPSJNIDI0IDYwIEwgNDYgNjAiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzNCODJGNiIgc3Ryb2tlLXdpZHRoPSIxMCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTSA3NSA0NSBMIDc1IDgwIiBmaWxsPSJub25lIiBzdHJva2U9IiMzQjgyRjYiIHN0cm9rZS13aWR0aD0iMTAiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxjaXJjbGUgY3g9Ijc1IiBjeT0iMjgiIHI9IjYiIGZpbGw9IiMzQjgyRjYiLz48L3N2Zz4=';
const _keyStore = new WeakMap();
const trim = (s) => (typeof s === 'string' ? s.trim() : String(s ?? '').trim());
const redactKey = (key) => {
if (!key) return '';
const k = String(key);
if (k.length <= 8) return 'sk-****';
return 'sk-****' + k.slice(-4);
};
const redactSensitive = (text) => {
if (!text) return '';
let s = String(text);
s = s.replace(/sk-[A-Za-z0-9_-]{8,}/g, 'sk-****');
s = s.replace(/Bearer\s+[A-Za-z0-9._\-+/=]+/gi, 'Bearer ****');
s = s.replace(
/("?(?:api[_-]?key|apikey|authorization|token|secret|password)"?\s*[:=]\s*"?)([^",\s}]{8,})/gi,
'$1****'
);
return s.slice(0, MAX_ERROR_BODY);
};
const estimateTokens = (text) => {
if (!text) return 0;
let cjk = 0;
let other = 0;
for (const ch of String(text)) {
const code = ch.codePointAt(0);
if (
(code >= 0x4e00 && code <= 0x9fff) ||
(code >= 0x3040 && code <= 0x30ff) ||
(code >= 0xac00 && code <= 0xd7af)
) {
cjk++;
} else {
other++;
}
}
return Math.ceil(cjk / 1.5 + other / 4);
};
const estimateMessagesTokens = (messages) =>
messages.reduce((sum, m) => sum + 4 + estimateTokens(m.content), 0);
const parseOptionalNumber = (raw, label) => {
const s = trim(raw);
if (s === '') return null;
const n = Number(s);
if (!Number.isFinite(n) || n < 0) {
throw new Error(`${label} 非法（${s}），本次设置已忽略`);
}
return n;
};
class CYSCRHUB_AI {
constructor(runtime) {
this.runtime = runtime || Scratch.vm?.runtime;
_keyStore.set(this, '');
this.apiUrl = 'https://api.deepseek.com';
this.model = 'deepseek-chat';
this.timeoutMs = DEFAULT_TIMEOUT;
this.systemPrompt = '';
this.temperature = null;
this.topP = null;
this.totalContext = null;
this.singleInputLimit = null;
this.singleOutputLimit = null;
this.history = [];
this.reply = '';
this.state = 'idle';
this.lastError = '';
this.lastDuration = 0;
this.abortController = null;
this._currentUserText = '';
this._requestStart = 0;
this._streamStarted = false;
this._timedOut = false;
this._redrawPending = false;
this._redrawTimer = null;
this._waiters = [];
}
getInfo() {
return {
id: 'cyscrHubAI',
name: 'CYSCRHUB AI',
color1: '#3B82F6',
color2: '#1E40AF',
color3: '#0F172A',
menuIconURI: ICON_URI,
blockIconURI: ICON_URI,
blocks: [
{
opcode: 'configureApi',
blockType: BlockType.COMMAND,
text: '配置接口地址 [URL] 与 API Key [KEY]',
arguments: {
URL: { type: ArgumentType.STRING, defaultValue: 'https://api.deepseek.com' },
KEY: { type: ArgumentType.STRING, defaultValue: '' }
}
},
{
opcode: 'setModel',
blockType: BlockType.COMMAND,
text: '配置模型名称 [MODEL]',
arguments: {
MODEL: { type: ArgumentType.STRING, defaultValue: 'deepseek-chat' }
}
},
{
opcode: 'setTimeout',
blockType: BlockType.COMMAND,
text: '设置请求超时 [MS] 毫秒',
arguments: {
MS: { type: ArgumentType.NUMBER, defaultValue: DEFAULT_TIMEOUT }
}
},
{
opcode: 'getModelList',
blockType: BlockType.REPORTER,
text: '获取模型列表'
},
{
opcode: 'getConfig',
blockType: BlockType.REPORTER,
text: '当前配置 [FIELD]',
arguments: {
FIELD: { type: ArgumentType.STRING, menu: 'configField', defaultValue: 'all' }
}
},
'---',
{
opcode: 'setSystemPrompt',
blockType: BlockType.COMMAND,
text: '设置 AI 提示词为 [TEXT]',
arguments: {
TEXT: { type: ArgumentType.STRING, defaultValue: '' }
}
},
{
opcode: 'setTemperature',
blockType: BlockType.COMMAND,
text: '设置温度 [T]',
arguments: {
T: { type: ArgumentType.STRING, defaultValue: '' }
}
},
{
opcode: 'setTopP',
blockType: BlockType.COMMAND,
text: '设置 top_p [P]',
arguments: {
P: { type: ArgumentType.STRING, defaultValue: '' }
}
},
{
opcode: 'setTotalContext',
blockType: BlockType.COMMAND,
text: '设置总上下文为 [TOKENS] token',
arguments: {
TOKENS: { type: ArgumentType.STRING, defaultValue: '' }
}
},
{
opcode: 'setSingleLimit',
blockType: BlockType.COMMAND,
text: '设置 [TYPE] 为 [TOKENS] token',
arguments: {
TYPE: { type: ArgumentType.STRING, menu: 'limitType', defaultValue: 'input' },
TOKENS: { type: ArgumentType.STRING, defaultValue: '' }
}
},
{
opcode: 'clearHistory',
blockType: BlockType.COMMAND,
text: '清空对话历史'
},
{
opcode: 'getContextUsage',
blockType: BlockType.REPORTER,
text: '上下文占用 [MODE]',
arguments: {
MODE: { type: ArgumentType.STRING, menu: 'usageMode', defaultValue: 'percent' }
}
},
'---',
{
opcode: 'isResponding',
blockType: BlockType.BOOLEAN,
text: '正在响应？'
},
{
opcode: 'getLastStatus',
blockType: BlockType.REPORTER,
text: '最后响应状态'
},
{
opcode: 'getLastError',
blockType: BlockType.REPORTER,
text: '最后错误信息'
},
{
opcode: 'waitForReply',
blockType: BlockType.COMMAND,
text: '等待 AI 回复完成'
},
{
opcode: 'abortRequest',
blockType: BlockType.COMMAND,
text: '中止当前请求'
},
{
opcode: 'getLastDuration',
blockType: BlockType.REPORTER,
text: '最后请求耗时（毫秒）'
},
'---',
{
opcode: 'chatAsync',
blockType: BlockType.COMMAND,
text: '使用 [MODE] 对话 AI [TEXT]',
arguments: {
MODE: { type: ArgumentType.STRING, menu: 'chatMode', defaultValue: 'stream' },
TEXT: { type: ArgumentType.STRING, defaultValue: '' }
}
},
{
opcode: 'chatSync',
blockType: BlockType.COMMAND,
text: '使用 [MODE] 对话 AI [TEXT] 并等待完成',
arguments: {
MODE: { type: ArgumentType.STRING, menu: 'chatMode', defaultValue: 'stream' },
TEXT: { type: ArgumentType.STRING, defaultValue: '' }
}
},
{
opcode: 'getReply',
blockType: BlockType.REPORTER,
text: 'AI 回复'
},
{
opcode: 'clearReply',
blockType: BlockType.COMMAND,
text: '清空回复显示'
}
],
menus: {
configField: {
acceptReporters: true,
items: [
{ text: '全部json', value: 'all' },
{ text: '接口地址', value: 'url' },
{ text: 'API Key', value: 'key' },
{ text: '模型名称', value: 'model' }
]
},
usageMode: {
acceptReporters: true,
items: [
{ text: '百分比', value: 'percent' },
{ text: '比值', value: 'ratio' },
{ text: '已用', value: 'used' },
{ text: '未用', value: 'unused' }
]
},
chatMode: {
acceptReporters: true,
items: [
{ text: '一次性', value: 'once' },
{ text: '流式输出', value: 'stream' }
]
},
limitType: {
acceptReporters: true,
items: [
{ text: '单次输入', value: 'input' },
{ text: '单次输出', value: 'output' }
]
}
}
};
}
_getApiKey() {
return _keyStore.get(this) || '';
}
_setApiKey(k) {
_keyStore.set(this, String(k || ''));
}
_normalizeApiUrl(raw) {
let u = trim(raw);
while (u.endsWith('/')) u = u.slice(0, -1);
if (!/\/v1(\/|$)/i.test(u)) u += '/v1';
return u;
}
_buildHeaders() {
const h = { 'Content-Type': 'application/json' };
const key = this._getApiKey();
if (key) h['Authorization'] = `Bearer ${key}`;
return h;
}
async _ensureFetchPermission(url) {
let u;
try {
u = new URL(url);
} catch (_) {
throw new Error('目标地址格式非法');
}
if (u.protocol !== 'http:' && u.protocol !== 'https:') {
throw new Error(`不支持的协议：${u.protocol}`);
}
if (typeof Scratch.canFetch === 'function') {
const allowed = await Scratch.canFetch(url);
if (!allowed) {
throw new Error('用户未授权访问该地址');
}
}
}
_setState(next) {
this.state = next;
if (next !== 'loading') {
this._notifyWaiters();
}
}
_notifyWaiters() {
const waiters = this._waiters;
this._waiters = [];
for (const w of waiters) {
try { w(); } catch (_) {}
}
}
_scheduleRedraw() {
if (this._redrawPending) return;
this._redrawPending = true;
const len = this.reply.length;
const delay = len > 8000 ? 64 : len > 2000 ? 32 : 16;
this._redrawTimer = globalThis.setTimeout(() => {
this._redrawPending = false;
this._redrawTimer = null;
this._requestRedraw();
}, delay);
}
_forceRedraw() {
if (this._redrawTimer) {
globalThis.clearTimeout(this._redrawTimer);
this._redrawTimer = null;
}
this._redrawPending = false;
this._requestRedraw();
}
_requestRedraw() {
try {
if (this.runtime && typeof this.runtime.requestRedraw === 'function') {
this.runtime.requestRedraw();
}
} catch (_) {}
}
_getEffectiveContextLimit() {
return this.totalContext != null ? this.totalContext : DEFAULT_CONTEXT;
}
_buildMessages(userText) {
const systemMsg = this.systemPrompt
? [{ role: 'system', content: this.systemPrompt }]
: [];
const userMsg = [{ role: 'user', content: userText }];
const hist = this.history.slice();
const totalLimit = this._getEffectiveContextLimit();
const singleInputLimit = this.singleInputLimit;
const fits = () => {
const all = [...systemMsg, ...hist, ...userMsg];
const tokens = estimateMessagesTokens(all);
if (tokens > totalLimit) return false;
if (singleInputLimit != null && tokens > singleInputLimit) return false;
return true;
};
while (!fits() && hist.length > 0) hist.shift();
if (!fits()) {
const tokens = estimateMessagesTokens([...systemMsg, ...userMsg]);
if (singleInputLimit != null && tokens > singleInputLimit) {
throw new Error(
`单次输入限额 ${singleInputLimit} 过小，无法容纳 system 提示词与本轮消息（约 ${tokens} token）`
);
}
}
return [...systemMsg, ...hist, ...userMsg];
}
_redactConfig() {
return {
url: this.apiUrl,
key: redactKey(this._getApiKey()),
model: this.model,
timeoutMs: this.timeoutMs,
systemPrompt: this.systemPrompt,
temperature: this.temperature,
topP: this.topP,
totalContext: this.totalContext,
singleInputLimit: this.singleInputLimit,
singleOutputLimit: this.singleOutputLimit
};
}
async _performRequest(mode, userText, signal) {
this._currentUserText = userText;
this.lastError = '';
this._requestStart = Date.now();
this._streamStarted = false;
this._timedOut = false;
this._setState('loading');
try {
const messages = this._buildMessages(userText);
const body = {
model: this.model,
messages,
stream: mode === 'stream'
};
if (this.temperature != null) body.temperature = this.temperature;
if (this.topP != null) body.top_p = this.topP;
if (this.singleOutputLimit != null) body.max_tokens = this.singleOutputLimit;
const base = this._normalizeApiUrl(this.apiUrl);
const targetUrl = `${base}/chat/completions`;
await this._ensureFetchPermission(targetUrl);
const response = await fetch(targetUrl, {
method: 'POST',
headers: this._buildHeaders(),
body: JSON.stringify(body),
signal
});
if (!response.ok) {
const errText = await response.text().catch(() => '');
throw new Error(`HTTP ${response.status} ${redactSensitive(errText)}`);
}
if (mode === 'stream') {
await this._consumeStream(response, signal);
} else {
const json = await response.json();
const content = json?.choices?.[0]?.message?.content;
if (typeof content !== 'string') {
throw new Error('响应格式异常：缺少 choices[0].message.content');
}
this.reply = content;
}
this.history.push({ role: 'user', content: userText });
this.history.push({ role: 'assistant', content: this.reply });
this.lastDuration = Date.now() - this._requestStart;
this._setState('success');
this._forceRedraw();
} catch (err) {
this.lastDuration = Date.now() - this._requestStart;
if (err && (err.name === 'AbortError' || signal?.aborted)) {
this.lastError = this._timedOut ? '请求超时' : '已中止';
this._setState('aborted');
} else {
this.lastError = redactSensitive(err?.message || '未知错误');
this._setState('error');
}
this._forceRedraw();
} finally {
this.abortController = null;
this._currentUserText = '';
this._timedOut = false;
}
}
async _consumeStream(response, signal) {
const reader = response.body.getReader();
const decoder = new TextDecoder('utf-8');
let buffer = '';
const appendDelta = (delta) => {
if (!delta) return;
if (!this._streamStarted) {
this.reply = '';
this._streamStarted = true;
}
this.reply += delta;
this._scheduleRedraw();
};
const processLine = (line) => {
const trimmed = line.trim();
if (!trimmed || !trimmed.startsWith('data:')) return;
const data = trimmed.slice(5).trim();
if (!data || data === '[DONE]') return;
if (data.startsWith(':') || data === 'ping' || data === 'heartbeat') return;
try {
const json = JSON.parse(data);
const delta = json?.choices?.[0]?.delta?.content;
if (typeof delta === 'string') appendDelta(delta);
} catch (_) {}
};
while (true) {
if (signal?.aborted) {
try { reader.cancel(); } catch (_) {}
throw new DOMException('Aborted', 'AbortError');
}
const { done, value } = await reader.read();
if (done) break;
buffer += decoder.decode(value, { stream: true });
const lines = buffer.split(/\r?\n/);
buffer = lines.pop() || '';
for (const line of lines) processLine(line);
}
buffer += decoder.decode();
if (buffer) {
for (const line of buffer.split(/\r?\n/)) processLine(line);
}
if (!this._streamStarted) this.reply = '';
}
configureApi(args) {
this.apiUrl = this._normalizeApiUrl(args.URL);
this._setApiKey(trim(args.KEY));
}
setModel(args) {
this.model = trim(args.MODEL) || 'deepseek-chat';
}
setTimeout(args) {
const n = Number(args.MS);
this.timeoutMs = Number.isFinite(n) && n >= MIN_TIMEOUT ? n : DEFAULT_TIMEOUT;
}
async getModelList() {
const base = this._normalizeApiUrl(this.apiUrl);
const targetUrl = `${base}/models`;
try {
await this._ensureFetchPermission(targetUrl);
const controller = new AbortController();
const timer = globalThis.setTimeout(() => controller.abort(), this.timeoutMs);
try {
const response = await fetch(targetUrl, {
method: 'GET',
headers: this._buildHeaders(),
signal: controller.signal
});
if (!response.ok) {
this.lastError = `HTTP ${response.status}`;
return '[]';
}
const json = await response.json();
const ids = (json?.data || []).map((m) => m.id).filter(Boolean);
this.lastError = '';
return JSON.stringify(ids);
} finally {
globalThis.clearTimeout(timer);
}
} catch (err) {
this.lastError = redactSensitive(err?.message || '获取模型列表失败');
return '[]';
}
}
getConfig(args) {
const field = args.FIELD;
if (field === 'url') return this.apiUrl;
if (field === 'key') return redactKey(this._getApiKey());
if (field === 'model') return this.model;
return JSON.stringify(this._redactConfig());
}
setSystemPrompt(args) {
this.systemPrompt = trim(args.TEXT);
}
setTemperature(args) {
try {
this.temperature = parseOptionalNumber(args.T, '温度');
} catch (err) {
this.lastError = err.message;
}
}
setTopP(args) {
try {
this.topP = parseOptionalNumber(args.P, 'top_p');
} catch (err) {
this.lastError = err.message;
}
}
setTotalContext(args) {
try {
this.totalContext = parseOptionalNumber(args.TOKENS, '总上下文');
} catch (err) {
this.lastError = err.message;
}
}
setSingleLimit(args) {
try {
const v = parseOptionalNumber(args.TOKENS, '单次限额');
if (args.TYPE === 'input') this.singleInputLimit = v;
else this.singleOutputLimit = v;
} catch (err) {
this.lastError = err.message;
}
}
clearHistory() {
this.history = [];
}
getContextUsage(args) {
const systemTokens = this.systemPrompt ? 4 + estimateTokens(this.systemPrompt) : 0;
const historyTokens = estimateMessagesTokens(this.history);
const currentUserTokens =
this.state === 'loading' && this._currentUserText
? 4 + estimateTokens(this._currentUserText)
: 0;
const used = systemTokens + historyTokens + currentUserTokens;
const limit = this._getEffectiveContextLimit();
const unused = Math.max(limit - used, 0);
const mode = args.MODE;
if (mode === 'used') return String(used);
if (mode === 'unused') return String(unused);
if (mode === 'ratio') return `${used}/${limit}`;
return String(Math.min(100, Math.round((used / limit) * 100))) + '%';
}
isResponding() {
return this.state === 'loading';
}
getLastStatus() {
return this.state;
}
getLastError() {
return this.lastError || '';
}
waitForReply() {
if (this.state !== 'loading') return Promise.resolve();
return new Promise((resolve) => this._waiters.push(resolve));
}
abortRequest() {
if (this.abortController) {
try { this.abortController.abort(); } catch (_) {}
}
}
getLastDuration() {
return String(this.lastDuration);
}
chatAsync(args) {
if (this.state === 'loading') return;
const mode = args.MODE;
const text = trim(args.TEXT);
if (!text) return;
this.abortController = new AbortController();
const { signal } = this.abortController;
const timer = globalThis.setTimeout(() => {
this._timedOut = true;
if (this.abortController) {
try { this.abortController.abort(); } catch (_) {}
}
}, this.timeoutMs);
this._performRequest(mode, text, signal).finally(() =>
globalThis.clearTimeout(timer)
);
}
chatSync(args) {
if (this.state === 'loading') return Promise.resolve();
const mode = args.MODE;
const text = trim(args.TEXT);
if (!text) return Promise.resolve();
this.abortController = new AbortController();
const { signal } = this.abortController;
const timer = globalThis.setTimeout(() => {
this._timedOut = true;
if (this.abortController) {
try { this.abortController.abort(); } catch (_) {}
}
}, this.timeoutMs);
return this._performRequest(mode, text, signal).finally(() =>
globalThis.clearTimeout(timer)
);
}
getReply() {
return this.reply;
}
clearReply() {
this.reply = '';
this._forceRedraw();
}
}
Scratch.extensions.register(new CYSCRHUB_AI(Scratch.vm?.runtime));
})(Scratch);