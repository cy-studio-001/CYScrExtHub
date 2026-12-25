(function (Scratch) {
'use strict';
const EXT_ID = 'mmoCollaboration';
const COLOR1 = '#3300ff';
const COLOR2 = '#5b46ff';
const COLOR3 = '#e9e6ff';
const ICON = 'data:image/svg+xml;base64,PHN2ZyB2ZXJzaW9uPSIxLjEiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyIgeG1sbnM6eGxpbms9Imh0dHA6Ly93d3cudzMub3JnLzE5OTkveGxpbmsiIHdpZHRoPSIxMDguMzI5MDUiIGhlaWdodD0iMTA3LjMyMDE0IiB2aWV3Qm94PSIwLDAsMTA4LjMyOTA1LDEwNy4zMjAxNCI+PGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoLTI2NS44MzU0OCwtMTI2LjMzOTkzKSI+PGcgc3Ryb2tlLW1pdGVybGltaXQ9IjEwIj48cGF0aCBkPSJNMjg2LjcyNjEyLDE0Ni41NTc5N2w3Mi40NzI5OCw3Mi40NzI5OCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNjMzY2ZmIiBzdHJva2Utd2lkdGg9IjcuNSIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTM0OS42MTQ1MSwxNDEuNTEzNDV2MzkuMzQ3MjhsLTQxLjAyODc5LDQxLjAyODc5aC0yMS41MjMzIiBmaWxsPSJub25lIiBzdHJva2U9IiM2MzNjZmYiIHN0cm9rZS13aWR0aD0iNy41IiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNMjkxLjUwNjgyLDE4My44MTc5N2MwLC0xOC40OTk0MSAxNC45OTY3NCwtMzMuNDk2MTUgMzMuNDk2MTUsLTMzLjQ5NjE1YzE4LjQ5OTQyLDAgMzMuNDk2MTUsMTQuOTk2NzQgMzMuNDk2MTUsMzMuNDk2MTVjMCwxOC40OTk0MiAtMTQuOTk2NzMsMzMuNDk2MTUgLTMzLjQ5NjE1LDMzLjQ5NjE1Yy0xOC40OTk0MSwwIC0zMy40OTYxNSwtMTQuOTk2NzMgLTMzLjQ5NjE1LC0zMy40OTYxNXoiIGZpbGw9IiMwMGZmZmYiIHN0cm9rZT0iIzMzMDBmZiIgc3Ryb2tlLXdpZHRoPSI1LjUiIHN0cm9rZS1saW5lY2FwPSJidXR0Ii8+PHBhdGggZD0iTTMxMS4yMjc5MiwxNzAuMTIzNDhsLTMuNjQwMjgsMjQuNzUzODgiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzMzMDBmZiIgc3Ryb2tlLXdpZHRoPSI4IiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNMzM1Ljk3MDc0LDE2OC40MDM4MWw2LjgxNzgsMjcuMjcxMjEiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzMzMDBmZiIgc3Ryb2tlLXdpZHRoPSI4IiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48cGF0aCBkPSJNMzExLjA3MDk0LDE3MC40Nzg3OWwxNi4wMDcwMiwxNC41MjQ4OCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMzMwMGZmIiBzdHJva2Utd2lkdGg9IjgiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPjxwYXRoIGQ9Ik0zMjguMjYzNjYsMTgzLjgxNzk3bDcuNDEwNjUsLTE1LjExNzczIiBmaWxsPSJub25lIiBzdHJva2U9IiMzMzAwZmYiIHN0cm9rZS13aWR0aD0iOCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+PHBhdGggZD0iTTMzNi44NjQ1MSwxNDEuODQ5NzVjMCwtNy4wNDE2MyA1LjcwODM3LC0xMi43NSAxMi43NSwtMTIuNzVjNy4wNDE2MywwIDEyLjc1LDUuNzA4MzcgMTIuNzUsMTIuNzVjMCw3LjA0MTYzIC01LjcwODM3LDEyLjc1IC0xMi43NSwxMi43NWMtNy4wNDE2MywwIC0xMi43NSwtNS43MDgzNyAtMTIuNzUsLTEyLjc1eiIgZmlsbD0iIzk5NjZmZiIgc3Ryb2tlPSJub25lIiBzdHJva2Utd2lkdGg9IjAuNSIgc3Ryb2tlLWxpbmVjYXA9ImJ1dHQiLz48cGF0aCBkPSJNMjc1LjI3NjgxLDIyMC40OTk3OWMwLC03LjA0MTYzIDUuNzA4MzcsLTEyLjc1IDEyLjc1LC0xMi43NWM3LjA0MTYzLDAgMTIuNzUsNS43MDgzNyAxMi43NSwxMi43NWMwLDcuMDQxNjMgLTUuNzA4MzcsMTIuNzUgLTEyLjc1LDEyLjc1Yy03LjA0MTYzLDAgLTEyLjc1LC01LjcwODM3IC0xMi43NSwtMTIuNzV6IiBmaWxsPSIjOTk2NmZmIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMC41IiBzdHJva2UtbGluZWNhcD0iYnV0dCIvPjxwYXRoIGQ9Ik0yNjUuODM1NDgsMTQzLjY5OTQxbDE3LjM1OTQ4LC0xNy4zNTk0OGwxNy4zNTk0OCwxNy4zNTk0OGwtMTcuMzU5NDgsMTcuMzU5NDh6IiBmaWxsPSIjMDBmZjUyIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMCIgc3Ryb2tlLWxpbmVjYXA9ImJ1dHQiLz48cGF0aCBkPSJNMzUxLjk2ODYyLDIzMy42NjAwN3YtMjIuMTk1OWgyMi4xOTU5djIyLjE5NTl6IiBmaWxsPSIjMDBmZjUyIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMCIgc3Ryb2tlLWxpbmVjYXA9ImJ1dHQiLz48L2c+PC9nPjwvc3ZnPg==';
const CLOUD_NS = '\u2601 03aM';
const CLOUD_PROJECT_ID = '03a-mmo';
const CHUNK = 180;
const SLOTS = 8;
const STATE_INTERVAL = 250;
const STALE_MS = 9000;
const HAT_WINDOW = 450;
const DOCS = 'https://dev.getgandi.com/extensions/simple-mmo';
const hash36 = text => {
let hash = 0;
const value = String(text || '');
for (let i = 0; i < value.length; i++) {
hash = ((hash << 5) - hash + value.charCodeAt(i)) | 0;
}
return Math.abs(hash).toString(36);
};
const clampText = (value, max) => {
const text = value === undefined || value === null ? '' : String(value);
return text.length > max ? text.slice(0, max) : text;
};
const encodeDigits = text => {
const bytes = new TextEncoder().encode(String(text || ''));
let out = '';
for (let i = 0; i < bytes.length; i++) {
out += String(bytes[i]).padStart(3, '0');
}
return out;
};
const decodeDigits = digits => {
const clean = String(digits || '').replace(/[^0-9]/g, '');
const size = Math.floor(clean.length / 3);
const bytes = new Uint8Array(size);
for (let i = 0; i < size; i++) {
bytes[i] = parseInt(clean.substr(i * 3, 3), 10);
}
try {
return new TextDecoder().decode(bytes);
} catch (e) {
return '';
}
};
const safeJson = (text, fallback) => {
try {
const parsed = JSON.parse(text);
return parsed === null || parsed === undefined ? fallback : parsed;
} catch (e) {
return fallback;
}
};
const randomId = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
const cloudHost = () => {
try {
const url = new URLSearchParams(window.location.search).get('cloud_host');
if (url) return url;
} catch (e) { }
try {
const runtime = Scratch.vm && Scratch.vm.runtime;
const host = runtime && runtime.cloudOptions && runtime.cloudOptions.cloudHost;
if (host) return host;
} catch (e) { }
try {
const local = window.localStorage.getItem('03a-cloud-server');
if (local && local.trim()) return local.trim();
} catch (e) { }
return 'wss://clouddata.turbowarp.org';
};
const toWsUrl = host => {
const text = String(host || '').trim();
if (!text) return '';
if (/^wss?:\/\
const proto = (typeof location !== 'undefined' && location.protocol === 'http:') ? 'ws://' : 'wss://';
return proto + text.replace(/^https?:\/\
};
class CloudBus {
constructor (options) {
this.room = options.room;
this.sid = options.sid;
this.user = 'mmo' + options.sid.slice(0, 12).replace(/[^A-Za-z0-9]/g, '');
this.onProfile = options.onProfile || (() => {});
this.onState = options.onState || (() => {});
this.onMessage = options.onMessage || (() => {});
this.onStatus = options.onStatus || (() => {});
this.onReady = options.onReady || (() => {});
this.base = `${CLOUD_NS}_${hash36(this.room)}`;
this.ws = null;
this.closed = false;
this.status = 'off';
this.slot = -1;
this.created = new Set();
this.queue = [];
this.pumpTimer = null;
this.pieces = new Map();
this.applied = new Map();
this.lastWritten = new Map();
this.reconnectTimer = null;
}
varName (kind, slot, chunk) {
return `${this.base}_${kind}${slot}_${chunk}`;
}
setStatus (status) {
this.status = status;
try {
this.onStatus(status);
} catch (e) { }
}
open () {
if (typeof WebSocket === 'undefined') {
this.setStatus('error');
return;
}
this.closed = false;
this.lastWritten.clear();
let ws;
try {
ws = new WebSocket(toWsUrl(cloudHost()));
} catch (e) {
this.setStatus('error');
return;
}
this.ws = ws;
this.setStatus('connecting');
ws.onopen = () => {
if (this.closed) return;
this.setStatus('online');
this.rawSend({method: 'handshake', user: this.user, project_id: CLOUD_PROJECT_ID});
setTimeout(() => {
if (!this.closed) this.claimSlot();
}, 1200);
};
ws.onmessage = event => this.handle(event && event.data);
ws.onerror = () => this.setStatus('error');
ws.onclose = () => {
this.ws = null;
this.queue = [];
if (this.pumpTimer) {
clearTimeout(this.pumpTimer);
this.pumpTimer = null;
}
if (this.closed) return;
this.setStatus('offline');
this.reconnectTimer = setTimeout(() => {
if (!this.closed) this.open();
}, 6000);
};
}
rawSend (payload) {
if (!this.ws || this.ws.readyState !== 1) return false;
try {
this.ws.send(`${JSON.stringify(payload)}\n`);
return true;
} catch (e) {
return false;
}
}
enqueue (payload) {
this.queue.push(payload);
this.pump();
}
pump () {
if (this.pumpTimer || !this.ws || this.ws.readyState !== 1 || this.queue.length === 0) return;
const payload = this.queue.shift();
this.rawSend(payload);
this.pumpTimer = setTimeout(() => {
this.pumpTimer = null;
this.pump();
}, 80);
}
claimSlot () {
const occupied = new Map();
this.pieces.forEach((piece, key) => {
const kind = key[0];
const slot = parseInt(key.slice(1), 10);
if (kind === 'n' && piece.text) {
const profile = safeJson(piece.text, null);
if (profile && profile.i) occupied.set(slot, profile.i);
}
});
let slot = -1;
for (let i = 0; i < SLOTS; i++) {
const owner = occupied.get(i);
if (!owner || owner === this.sid) {
slot = i;
break;
}
}
if (slot === -1) slot = Math.floor(Math.random() * SLOTS);
this.slot = slot;
this.onStatus(`slot:${slot}`);
try {
this.onReady();
} catch (e) { }
}
write (kind, slot, payload) {
if (slot < 0) return;
const digits = encodeDigits(JSON.stringify(payload));
const key = `${kind}${slot}`;
if (this.lastWritten.get(key) === digits) return;
this.lastWritten.set(key, digits);
const chunks = [];
for (let i = 0; i < digits.length; i += CHUNK) chunks.push(digits.slice(i, i + CHUNK));
this.setVar(this.varName(kind, slot, 0), String(chunks.length));
chunks.forEach((chunk, index) => this.setVar(this.varName(kind, slot, index + 1), chunk));
}
setVar (name, value) {
if (!this.created.has(name)) {
this.created.add(name);
this.enqueue({method: 'create', name, value: '', user: this.user});
}
this.enqueue({method: 'set', name, value, user: this.user});
}
handle (raw) {
if (!raw || typeof raw !== 'string') return;
raw.split('\n').forEach(line => {
if (!line) return;
let msg;
try {
msg = JSON.parse(line);
} catch (e) {
return;
}
if (!msg || typeof msg.name !== 'string' || msg.method !== 'set') return;
if (msg.name.indexOf(`${this.base}_`) !== 0) return;
const rest = msg.name.slice(this.base.length + 1);
const match = /^([a-z])(\d+)_(\d+)$/.exec(rest);
if (!match) return;
const kind = match[1];
const slot = parseInt(match[2], 10);
const chunk = parseInt(match[3], 10);
const value = msg.value === undefined || msg.value === null ? '' : String(msg.value);
if (!value || !/^[0-9]+$/.test(value)) return;
const key = `${kind}${slot}`;
if (!this.pieces.has(key)) this.pieces.set(key, {count: 0, parts: new Map(), text: '', applied: ''});
const piece = this.pieces.get(key);
if (chunk === 0) {
piece.count = parseInt(value, 10) || 0;
} else {
piece.parts.set(chunk, value);
}
this.assemble(key, piece);
});
}
assemble (key, piece) {
if (!piece.count) return;
const parts = [];
for (let i = 1; i <= piece.count; i++) {
const part = piece.parts.get(i);
if (!part) return;
parts.push(part);
}
const text = decodeDigits(parts.join(''));
if (!text || text === piece.applied) return;
piece.applied = text;
piece.text = text;
const kind = key[0];
const slot = parseInt(key.slice(1), 10);
const payload = safeJson(text, null);
if (!payload) return;
if (payload.i === this.sid) return;
if (kind === 'n') this.onProfile(slot, payload);
else if (kind === 's') this.onState(slot, payload);
else if (kind === 'm') this.onMessage(slot, payload);
}
readText (kind, slot) {
const piece = this.pieces.get(`${kind}${slot}`);
return piece ? piece.text : '';
}
close () {
this.closed = true;
if (this.reconnectTimer) {
clearTimeout(this.reconnectTimer);
this.reconnectTimer = null;
}
if (this.pumpTimer) {
clearTimeout(this.pumpTimer);
this.pumpTimer = null;
}
this.queue = [];
if (this.ws) {
try {
this.ws.close();
} catch (e) { }
this.ws = null;
}
this.setStatus('off');
}
}
class CollabBus {
constructor (options) {
this.room = options.room;
this.sid = options.sid;
this.onProfile = options.onProfile || (() => {});
this.onState = options.onState || (() => {});
this.onMessage = options.onMessage || (() => {});
this.onStatus = options.onStatus || (() => {});
this.service = null;
this.handler = null;
}
static available () {
try {
const Service = window.CollaborationService;
if (!Service || typeof Service.getInstance !== 'function') return false;
const service = Service.getInstance();
return !!(service && service.isConnected);
} catch (e) {
return false;
}
}
open () {
try {
const Service = window.CollaborationService;
const service = Service && Service.getInstance();
if (!service) {
this.onStatus('error');
return;
}
this.service = service;
if (!service.messageHandlers) service.messageHandlers = {};
this.handler = (payload, conn) => {
if (!payload || typeof payload !== 'object') return;
const kind = payload.k;
const sender = payload.i || (conn && conn.peer);
if (!sender || sender === this.sid) return;
if (kind === 'n') this.onProfile(sender, payload);
else if (kind === 's') this.onState(sender, payload);
else if (kind === 'm') this.onMessage(sender, payload);
};
service.messageHandlers['mmo-sync'] = this.handler;
this.onStatus('online');
} catch (e) {
this.onStatus('error');
}
}
write (kind, payload) {
if (!this.service) return;
try {
this.service.sendMessage('mmo-sync', Object.assign({k: kind, i: this.sid}, payload));
} catch (e) { }
}
close () {
if (this.service && this.service.messageHandlers) {
try {
delete this.service.messageHandlers['mmo-sync'];
} catch (e) { }
}
this.service = null;
this.onStatus('off');
}
}
class MMOCollaboration {
constructor (runtime) {
this.runtime = runtime;
this.sid = randomId();
this.name = '';
this.roomId = '';
this.serverId = '';
this.roomType = 'broadcast';
this.extra = '';
this.bus = null;
this.transport = 'none';
this.players = new Map();
this.selfState = {x: 0, y: 0, dir: 90, size: 100, costume: ''};
this.stateSeq = 0;
this.msgSeq = 0;
this.autoSync = false;
this.syncTimer = null;
this.lastJoinAt = 0;
this.lastLeaveAt = 0;
this.lastMessageAt = 0;
this.lastMessageText = '';
this.lastMsgSender = '';
this.receivedSeqs = new Map();
this.allowMultiLogin = true;
this.lastPing = 0;
this.pingAt = 0;
this.tickCount = 0;
this.profileDirty = true;
}
getInfo () {
return {
id: EXT_ID,
name: 'MMO-Collaboration',
color1: COLOR1,
color2: COLOR2,
color3: COLOR3,
blockIconURI: ICON,
menuIconURI: ICON,
docsURI: DOCS,
blocks: [
{blockType: Scratch.BlockType.LABEL, text: '房间 · 连接'},
{
opcode: 'joinRoom',
blockType: Scratch.BlockType.COMMAND,
text: '加入 [MODE] 房间 类型 [TYPE] 服务器ID [SERVER] 额外数据 [EXTRA] 名字 [NAME]',
arguments: {
MODE: {type: Scratch.ArgumentType.STRING, menu: 'joinMode', defaultValue: 'both'},
TYPE: {type: Scratch.ArgumentType.STRING, menu: 'roomType', defaultValue: 'broadcast'},
SERVER: {type: Scratch.ArgumentType.STRING, defaultValue: 'mmo-room-1'},
EXTRA: {type: Scratch.ArgumentType.STRING, defaultValue: ''},
NAME: {type: Scratch.ArgumentType.STRING, defaultValue: ''}
},
documentation: '对应 Gandi「加入/创建房间」。03Aeditor 里这条路会自动选通道：已连着实时协作房间就走协作服务器，否则走云变量服务器。'
},
{
opcode: 'leaveRoom',
blockType: Scratch.BlockType.COMMAND,
text: '断开与当前房间的连接'
},
{
opcode: 'isConnected',
blockType: Scratch.BlockType.BOOLEAN,
text: '已连接房间？'
},
{
opcode: 'transportName',
blockType: Scratch.BlockType.REPORTER,
text: '当前通道'
},
{
opcode: 'myInfo',
blockType: Scratch.BlockType.REPORTER,
text: '我的 [PROP]',
arguments: {
PROP: {type: Scratch.ArgumentType.STRING, menu: 'myProp', defaultValue: 'sessionId'}
}
},
{blockType: Scratch.BlockType.LABEL, text: '玩家 · 数据'},
{
opcode: 'playerCount',
blockType: Scratch.BlockType.REPORTER,
text: '房间玩家数'
},
{
opcode: 'playerList',
blockType: Scratch.BlockType.REPORTER,
text: '玩家列表格式 [FORMAT]',
arguments: {
FORMAT: {type: Scratch.ArgumentType.STRING, menu: 'listFormat', defaultValue: 'json'}
}
},
{
opcode: 'playerProp',
blockType: Scratch.BlockType.REPORTER,
text: '第 [INDEX] 个玩家的 [PROP]',
arguments: {
INDEX: {type: Scratch.ArgumentType.NUMBER, defaultValue: 1},
PROP: {type: Scratch.ArgumentType.STRING, menu: 'playerProp', defaultValue: 'name'}
}
},
{
opcode: 'playerPropByName',
blockType: Scratch.BlockType.REPORTER,
text: '玩家 [NAME] 的 [PROP]',
arguments: {
NAME: {type: Scratch.ArgumentType.STRING, defaultValue: '玩家1'},
PROP: {type: Scratch.ArgumentType.STRING, menu: 'playerProp', defaultValue: 'x'}
}
},
{
opcode: 'setState',
blockType: Scratch.BlockType.COMMAND,
text: '设置我的 [PROP] 为 [VALUE]',
arguments: {
PROP: {type: Scratch.ArgumentType.STRING, menu: 'stateProp', defaultValue: 'x'},
VALUE: {type: Scratch.ArgumentType.STRING, defaultValue: '0'}
}
},
{
opcode: 'startAutoSync',
blockType: Scratch.BlockType.COMMAND,
text: '开始自动同步我的状态（每 [MS] 毫秒）',
arguments: {
MS: {type: Scratch.ArgumentType.NUMBER, defaultValue: 300}
},
documentation: '和 Gandi 的「自动同步玩家状态」等价：把角色的 x / y / 方向 / 大小 / 造型名打包发出去。'
},
{
opcode: 'stopAutoSync',
blockType: Scratch.BlockType.COMMAND,
text: '停止自动同步我的状态'
},
{
opcode: 'syncNow',
blockType: Scratch.BlockType.COMMAND,
text: '立即同步一次我的状态'
},
{blockType: Scratch.BlockType.LABEL, text: '消息'},
{
opcode: 'sendMessage',
blockType: Scratch.BlockType.COMMAND,
text: '向 [TARGET] 发送消息 [MESSAGE]',
arguments: {
TARGET: {type: Scratch.ArgumentType.STRING, menu: 'msgTarget', defaultValue: 'all'},
MESSAGE: {type: Scratch.ArgumentType.STRING, defaultValue: '你好'}
}
},
{
opcode: 'sendMessageTo',
blockType: Scratch.BlockType.COMMAND,
text: '向会话 [SID] 单播消息 [MESSAGE]',
arguments: {
SID: {type: Scratch.ArgumentType.STRING, defaultValue: ''},
MESSAGE: {type: Scratch.ArgumentType.STRING, defaultValue: '你好'}
}
},
{
opcode: 'lastMessage',
blockType: Scratch.BlockType.REPORTER,
text: '收到的最后一条消息'
},
{
opcode: 'lastMessageFrom',
blockType: Scratch.BlockType.REPORTER,
text: '最后一条消息的发送者'
},
{blockType: Scratch.BlockType.LABEL, text: '事件（放在最上面当帽子用）'},
{
opcode: 'whenPlayerJoin',
blockType: Scratch.BlockType.HAT,
text: '当有玩家加入房间',
},
{
opcode: 'whenPlayerLeave',
blockType: Scratch.BlockType.HAT,
text: '当有玩家离开房间',
},
{
opcode: 'whenReceiveMessage',
blockType: Scratch.BlockType.HAT,
text: '当收到新消息',
},
{blockType: Scratch.BlockType.LABEL, text: '其它（对照 Gandi 的同名积木）'},
{
opcode: 'ping',
blockType: Scratch.BlockType.REPORTER,
text: '当前延迟（毫秒）'
},
{
opcode: 'setMultiLogin',
blockType: Scratch.BlockType.COMMAND,
text: '允许同一账号多开：[ALLOW]',
arguments: {
ALLOW: {type: Scratch.ArgumentType.STRING, menu: 'switchMenu', defaultValue: 'true'}
}
},
{
opcode: 'cloneFromPlayer',
blockType: Scratch.BlockType.COMMAND,
text: '按第 [INDEX] 个玩家生成数据源克隆'
},
{
opcode: 'cloneFromPlayerByName',
blockType: Scratch.BlockType.COMMAND,
text: '按玩家 [NAME] 生成数据源克隆'
},
{
opcode: 'isDataSourceClone',
blockType: Scratch.BlockType.BOOLEAN,
text: '这个角色是数据源克隆？'
},
{
opcode: 'isMyDataSourceClone',
blockType: Scratch.BlockType.BOOLEAN,
text: '这个克隆体是按我自己生成的？'
}
],
menus: {
joinMode: {
acceptReporters: false,
items: [
{text: '加入或创建', value: 'both'},
{text: '创建', value: 'create'}
]
},
roomType: {
acceptReporters: false,
items: [
{text: '广播', value: 'broadcast'},
{text: '游戏室', value: 'match'},
{text: '大厅', value: 'lobby'}
]
},
myProp: {
acceptReporters: true,
items: [
{text: '会话ID', value: 'sessionId'},
{text: '名字', value: 'name'},
{text: '房间ID', value: 'roomId'},
{text: '房间类型', value: 'roomType'},
{text: '服务器ID', value: 'serverId'},
{text: '玩家数', value: 'playerCount'},
{text: '延迟', value: 'ping'},
{text: 'x', value: 'x'},
{text: 'y', value: 'y'},
{text: '方向', value: 'direction'},
{text: '大小', value: 'size'},
{text: '造型', value: 'costume'},
{text: '额外数据', value: 'extra'},
{text: '通道', value: 'transport'}
]
},
playerProp: {
acceptReporters: true,
items: [
{text: '会话ID', value: 'sessionId'},
{text: '名字', value: 'name'},
{text: 'x', value: 'x'},
{text: 'y', value: 'y'},
{text: '方向', value: 'direction'},
{text: '大小', value: 'size'},
{text: '造型', value: 'costume'},
{text: '额外数据', value: 'extra'},
{text: '在线', value: 'online'}
]
},
stateProp: {
acceptReporters: true,
items: [
{text: 'x', value: 'x'},
{text: 'y', value: 'y'},
{text: '方向', value: 'direction'},
{text: '大小', value: 'size'},
{text: '造型', value: 'costume'},
{text: '额外数据', value: 'extra'}
]
},
listFormat: {
acceptReporters: false,
items: [
{text: 'JSON', value: 'json'},
{text: '默认（分号分隔）', value: 'plain'}
]
},
msgTarget: {
acceptReporters: true,
items: [
{text: '所有人', value: 'all'},
{text: '除自己外', value: 'others'}
]
},
switchMenu: {
acceptReporters: false,
items: [
{text: '允许', value: 'true'},
{text: '禁止', value: 'false'}
]
}
}
};
}
joinRoom (args) {
this.leaveRoom();
this.serverId = clampText(args.SERVER, 48) || 'mmo-room-1';
this.roomType = args.TYPE || 'broadcast';
this.extra = clampText(args.EXTRA, 200);
this.name = clampText(args.NAME, 24) || `玩家${this.sid.slice(0, 4)}`;
this.roomId = `${this.serverId}:${this.roomType}`;
const useCollab = CollabBus.available();
this.transport = useCollab ? 'collab' : 'cloud';
const bus = useCollab ? new CollabBus({
room: this.roomId,
sid: this.sid,
onProfile: (key, payload) => this.applyProfile(key, payload),
onState: (key, payload) => this.applyState(key, payload),
onMessage: (key, payload) => this.applyMessage(key, payload),
onStatus: status => {
if (status === 'error' || status === 'off') {
if (this.bus === bus && this.transport === 'collab') this.fallbackToCloud();
}
}
}) : new CloudBus({
room: this.roomId,
sid: this.sid,
onProfile: (slot, payload) => this.applyProfile(payload.i || `slot${slot}`, payload),
onState: (slot, payload) => this.applyState(payload.i || `slot${slot}`, payload),
onMessage: (slot, payload) => this.applyMessage(payload.i || `slot${slot}`, payload),
onReady: () => {
this.syncSelfProfile();
this.syncSelfState();
},
onStatus: status => {
if (status === 'error' && this.bus === bus && this.transport === 'cloud') {
this.transport = 'offline';
}
}
});
this.bus = bus;
bus.open();
this.syncSelfProfile();
this.syncSelfState();
this.players.set(this.sid, {
sid: this.sid,
name: this.name,
x: this.selfState.x,
y: this.selfState.y,
direction: this.selfState.dir,
size: this.selfState.size,
costume: this.selfState.costume,
extra: this.extra,
online: true,
ts: Date.now()
});
if (!this.syncTimer) {
this.syncTimer = setInterval(() => this.tick(), STATE_INTERVAL);
}
}
fallbackToCloud () {
const bus = this.bus;
if (bus && bus.close) bus.close();
this.transport = 'cloud';
const cloud = new CloudBus({
room: this.roomId,
sid: this.sid,
onProfile: (slot, payload) => this.applyProfile(payload.i || `slot${slot}`, payload),
onState: (slot, payload) => this.applyState(payload.i || `slot${slot}`, payload),
onMessage: (slot, payload) => this.applyMessage(payload.i || `slot${slot}`, payload),
onReady: () => {
this.syncSelfProfile();
this.syncSelfState();
}
});
this.bus = cloud;
cloud.open();
this.syncSelfProfile();
this.syncSelfState();
}
writeOut (kind, payload) {
if (!this.bus) return;
if (this.bus instanceof CloudBus) this.bus.write(kind, this.bus.slot, payload);
else this.bus.write(kind, payload);
}
leaveRoom () {
if (this.syncTimer) {
clearInterval(this.syncTimer);
this.syncTimer = null;
}
if (this.bus) {
try {
this.writeOut('s', {i: this.sid, x: 0, y: 0, d: 0, z: 0, c: '', q: 0, left: 1});
} catch (e) { }
try {
this.bus.close();
} catch (e) { }
this.bus = null;
}
this.players.clear();
this.players.delete(this.sid);
this.transport = 'none';
this.roomId = '';
this.receivedSeqs.clear();
}
tick () {
if (!this.bus) return;
const now = Date.now();
this.players.forEach((player, sid) => {
if (sid !== this.sid && now - player.ts > STALE_MS) {
this.players.delete(sid);
this.lastLeaveAt = now;
}
});
this.tickCount++;
if (this.profileDirty || this.tickCount % 40 === 0) {
this.profileDirty = false;
this.syncSelfProfile();
}
if (this.autoSync) this.captureTargetState();
const self = this.players.get(this.sid);
if (self) {
self.name = this.name;
self.extra = this.extra;
self.x = this.selfState.x;
self.y = this.selfState.y;
self.direction = this.selfState.dir;
self.size = this.selfState.size;
self.costume = this.selfState.costume;
self.ts = Date.now();
}
if (this.stateSeq > 0) this.syncSelfState();
if (this.pingAt && now - this.pingAt > 5000) this.updatePing();
}
updatePing () {
this.pingAt = Date.now();
const sample = [];
this.players.forEach(player => {
if (player.sid !== this.sid) sample.push(player.ts);
});
if (!sample.length) {
this.lastPing = 0;
return;
}
const newest = Math.max.apply(null, sample);
this.lastPing = Math.max(0, Date.now() - newest);
}
syncSelfProfile () {
if (!this.bus) return;
this.writeOut('n', {
i: this.sid,
n: this.name,
e: this.extra,
r: this.roomId
});
}
syncSelfState () {
if (!this.bus) return;
this.stateSeq++;
this.writeOut('s', {
i: this.sid,
x: Math.round(this.selfState.x * 10) / 10,
y: Math.round(this.selfState.y * 10) / 10,
d: Math.round(this.selfState.dir),
z: Math.round(this.selfState.size),
c: this.selfState.costume,
q: this.stateSeq
});
const self = this.players.get(this.sid);
if (self) self.ts = Date.now();
}
captureTargetState () {
const target = this.currentSprite();
if (!target) return;
this.selfState.x = typeof target.x === 'number' ? target.x : this.selfState.x;
this.selfState.y = typeof target.y === 'number' ? target.y : this.selfState.y;
this.selfState.dir = typeof target.direction === 'number' ? target.direction : this.selfState.dir;
this.selfState.size = typeof target.size === 'number' ? target.size : this.selfState.size;
try {
const costume = target.getCurrentCostume && target.sprite.costumes[target.currentCostume];
if (costume && costume.name) this.selfState.costume = costume.name;
} catch (e) { }
}
currentSprite () {
try {
const runtime = this.runtime || (Scratch.vm && Scratch.vm.runtime);
return runtime && runtime.getEditingTarget ? runtime.getEditingTarget() : null;
} catch (e) {
return null;
}
}
applyProfile (sid, payload) {
if (!sid || sid === this.sid) return;
const existing = this.players.get(sid);
const player = existing || {sid, x: 0, y: 0, direction: 90, size: 100, costume: '', ts: 0};
player.name = payload.n || player.name || '';
player.extra = payload.e === undefined ? player.extra : payload.e;
player.online = true;
player.ts = player.ts || 0;
if (!existing) {
this.players.set(sid, player);
this.lastJoinAt = Date.now();
this.profileDirty = true;
}
}
applyState (sid, payload) {
if (!sid || sid === this.sid) return;
let player = this.players.get(sid);
if (!player) {
player = {sid, name: '', extra: '', online: true, ts: 0};
this.players.set(sid, player);
this.lastJoinAt = Date.now();
this.profileDirty = true;
}
if (payload.left) {
this.players.delete(sid);
this.lastLeaveAt = Date.now();
return;
}
player.x = Number(payload.x) || 0;
player.y = Number(payload.y) || 0;
player.direction = Number(payload.d) || 0;
player.size = Number(payload.z) || 100;
player.costume = payload.c || '';
player.ts = Date.now();
player.online = true;
}
applyMessage (sid, payload) {
if (!sid || sid === this.sid) return;
const seq = Number(payload.q) || 0;
if (this.receivedSeqs.get(sid) === seq) return;
this.receivedSeqs.set(sid, seq);
if (payload.t && payload.t !== this.sid && payload.t !== 'all' && payload.t !== 'others') return;
this.lastMessageText = payload.m === undefined ? '' : String(payload.m);
this.lastMsgSender = payload.n || sid;
this.lastMessageAt = Date.now();
}
leaveRoomBlock () {
this.leaveRoom();
}
isConnected () {
return !!this.bus && this.bus.status !== 'off' && this.bus.status !== 'offline' && this.transport !== 'offline';
}
transportName () {
if (this.transport === 'collab') return '协作服务器';
if (this.transport === 'cloud') return '云变量服务器';
return '未连接';
}
myInfo (args) {
const prop = args.PROP;
if (prop === 'sessionId') return this.sid;
if (prop === 'name') return this.name;
if (prop === 'roomId') return this.roomId;
if (prop === 'roomType') return this.roomType;
if (prop === 'serverId') return this.serverId;
if (prop === 'playerCount') return this.players.size;
if (prop === 'ping') return this.lastPing;
if (prop === 'x') return Math.round(this.selfState.x);
if (prop === 'y') return Math.round(this.selfState.y);
if (prop === 'direction') return Math.round(this.selfState.dir);
if (prop === 'size') return Math.round(this.selfState.size);
if (prop === 'costume') return this.selfState.costume;
if (prop === 'extra') return this.extra;
if (prop === 'transport') return this.transportName();
return '';
}
playerCount () {
return this.players.size;
}
sortedPlayers () {
return Array.from(this.players.values()).sort((a, b) => (a.ts || 0) - (b.ts || 0));
}
playerList (args) {
const players = this.sortedPlayers();
if (args.FORMAT === 'plain') {
return players.map(player => `${player.sid},${player.name},${Math.round(player.x || 0)},${Math.round(player.y || 0)}`).join(';');
}
return JSON.stringify(players.map(player => ({
name: player.name || '',
sessionId: player.sid,
x: Math.round(player.x || 0),
y: Math.round(player.y || 0),
direction: Math.round(player.direction || 0),
scale: Math.round(player.size || 100),
costume: player.costume || '',
extra: player.extra || '',
connected: player.online !== false
})));
}
playerAt (index) {
const players = this.sortedPlayers();
const position = Math.floor(Number(index) || 0);
if (position < 1) return null;
return players[position - 1] || null;
}
propOf (player, prop) {
if (!player) return '';
switch (prop) {
case 'sessionId': return player.sid;
case 'name': return player.name || '';
case 'x': return Math.round(player.x || 0);
case 'y': return Math.round(player.y || 0);
case 'direction': return Math.round(player.direction || 0);
case 'size': return Math.round(player.size || 100);
case 'costume': return player.costume || '';
case 'extra': return player.extra || '';
case 'online': return player.online !== false;
default: return '';
}
}
playerProp (args) {
return this.propOf(this.playerAt(args.INDEX), args.PROP);
}
playerPropByName (args) {
const name = String(args.NAME || '').trim();
const player = this.sortedPlayers().find(item => (item.name || '') === name);
return this.propOf(player, args.PROP);
}
setState (args) {
const prop = args.PROP;
const value = args.VALUE;
if (prop === 'x') this.selfState.x = Number(value) || 0;
else if (prop === 'y') this.selfState.y = Number(value) || 0;
else if (prop === 'direction') this.selfState.dir = Number(value) || 0;
else if (prop === 'size') this.selfState.size = Number(value) || 100;
else if (prop === 'costume') this.selfState.costume = clampText(value, 40);
else if (prop === 'extra') this.extra = clampText(value, 200);
this.syncSelfState();
if (prop === 'extra') this.syncSelfProfile();
}
startAutoSync (args) {
this.autoSync = true;
const ms = Math.max(120, Math.min(2000, Number(args.MS) || 300));
if (this.syncTimer) clearInterval(this.syncTimer);
this.syncTimer = setInterval(() => this.tick(), ms);
}
stopAutoSync () {
this.autoSync = false;
}
syncNow () {
this.captureTargetState();
this.syncSelfState();
}
sendMessage (args) {
const target = args.TARGET === 'others' ? 'others' : 'all';
this.broadcast(args.MESSAGE, target);
}
sendMessageTo (args) {
const sid = String(args.SID || '').trim();
if (!sid || !this.bus) return;
this.broadcast(args.MESSAGE, sid);
}
broadcast (message, target) {
if (!this.bus) return;
this.msgSeq++;
this.writeOut('m', {
i: this.sid,
q: this.msgSeq,
t: target,
m: clampText(message, 120),
n: this.name
});
}
lastMessage () {
return this.lastMessageText;
}
lastMessageFrom () {
return this.lastMsgSender;
}
whenPlayerJoin () {
return Date.now() - this.lastJoinAt < HAT_WINDOW;
}
whenPlayerLeave () {
return Date.now() - this.lastLeaveAt < HAT_WINDOW;
}
whenReceiveMessage () {
return Date.now() - this.lastMessageAt < HAT_WINDOW;
}
ping () {
return this.lastPing;
}
setMultiLogin (args) {
this.allowMultiLogin = args.ALLOW !== 'false';
}
makeDataClone (sid, util) {
const runtime = this.runtime || (Scratch.vm && Scratch.vm.runtime);
if (!runtime) return;
const target = (util && util.target) || this.currentSprite();
if (!target || typeof target.makeClone !== 'function') return;
const before = runtime.targets.length;
target.makeClone();
if (runtime.targets.length > before) {
const clone = runtime.targets[runtime.targets.length - 1];
clone._mmoSourceSid = sid || '';
clone._mmoOwnerSid = this.sid;
}
}
cloneFromPlayer (args, util) {
const player = this.playerAt(args.INDEX);
this.makeDataClone(player ? player.sid : '', util);
}
cloneFromPlayerByName (args, util) {
const name = String(args.NAME || '').trim();
const player = this.sortedPlayers().find(item => (item.name || '') === name);
this.makeDataClone(player ? player.sid : '', util);
}
isDataSourceClone (args, util) {
return !!(util && util.target && util.target._mmoSourceSid);
}
isMyDataSourceClone (args, util) {
return !!(util && util.target && util.target._mmoOwnerSid === this.sid);
}
}
Scratch.extensions.register(new MMOCollaboration(Scratch.vm && Scratch.vm.runtime));
})(Scratch);