/**
 * app.js — Điều khiển giao diện & giao tiếp với Web Worker.
 * Không chứa logic AI. Chỉ lo UI + giao thức.
 */

// === Tham chiếu DOM ===
const messagesEl  = document.getElementById('messages');
const inputEl     = document.getElementById('user-input');
const sendBtn     = document.getElementById('send-btn');
const sendIcon    = document.getElementById('send-icon');
const statusEl    = document.getElementById('status');
const clearBtn    = document.getElementById('clear-btn');
const chatContainer = document.getElementById('chat-container');

// === Trạng thái ===
let worker = null;
let isReady = false;
let isGenerating = false;
let history = [];            // [{role, content}, ...]
let currentBotBubble = null; // Bubble đang được stream
let currentBotText = '';

// === Khởi tạo Worker ===
function initWorker() {
    worker = new Worker(new URL('./worker.js?v=2', import.meta.url), { type: 'module' });

    worker.onmessage = (event) => {
        const data = event.data;
        switch (data.type) {
            case 'status':  setStatus(data.text, 'loading'); break;
            case 'ready':   onWorkerReady(); break;
            case 'token':   onToken(data.text); break;
            case 'done':    onDone(); break;
            case 'error':   onError(data.message); break;
        }
    };

    worker.onerror = (e) => onError(e.message || 'Lỗi worker không xác định');

    // Yêu cầu worker khởi tạo
    worker.postMessage({ type: 'init' });
}

// === Xử lý sự kiện từ Worker ===
function onWorkerReady() {
    isReady = true;
    inputEl.disabled = false;
    sendBtn.disabled = false;
    inputEl.focus();
    setStatus('Sẵn sàng', 'ready');
}

function onToken(text) {
    if (!currentBotBubble) return;
    currentBotText += text;
    currentBotBubble.textContent = currentBotText;
    scrollToBottom();
}

function onDone() {
    if (currentBotBubble) {
        // Lưu phản hồi của bot vào lịch sử
        history.push({ role: 'assistant', content: currentBotText });
    }
    finishGenerating();
}

function onError(msg) {
    setStatus('Lỗi', 'error');
    if (!currentBotBubble) {
        currentBotBubble = createBubble('bot');
    }
    currentBotBubble.textContent = '⚠️ ' + msg;
    currentBotBubble.style.color = 'var(--danger)';
    finishGenerating();
}

// === Gửi tin nhắn ===
function sendMessage() {
    const text = inputEl.value.trim();
    if (!text || !isReady || isGenerating) return;

    // 1. Hiển thị tin nhắn người dùng
    addMessage('user', text);
    history.push({ role: 'user', content: text });

    // 2. Xóa input & reset chiều cao
    inputEl.value = '';
    autoResize();

    // 3. Chuẩn bị bubble cho bot
    startGenerating();
    currentBotText = '';
    currentBotBubble = createBubble('bot');
    currentBotBubble.innerHTML = '<span class="cursor"></span>';

    // 4. Gửi cho worker
    worker.postMessage({ type: 'generate', messages: history });
}

// === UI Helpers ===
function addMessage(role, text) {
    const wrap = document.createElement('div');
    wrap.className = `msg msg-${role}`;
    wrap.innerHTML = `
        <div class="avatar">${role === 'user' ? '🧑' : '🤖'}</div>
        <div class="bubble"></div>
    `;
    wrap.querySelector('.bubble').textContent = text;
    messagesEl.appendChild(wrap);
    scrollToBottom();
}

function createBubble(role) {
    const wrap = document.createElement('div');
    wrap.className = `msg msg-${role}`;
    wrap.innerHTML = `
        <div class="avatar">${role === 'user' ? '🧑' : '🤖'}</div>
        <div class="bubble"></div>
    `;
    messagesEl.appendChild(wrap);
    scrollToBottom();
    return wrap.querySelector('.bubble');
}

function setStatus(text, kind) {
    statusEl.textContent = text;
    statusEl.className = `status status-${kind}`;
}

function startGenerating() {
    isGenerating = true;
    sendBtn.classList.add('generating');
    sendIcon.textContent = '⏳';
}

function finishGenerating() {
    isGenerating = false;
    sendBtn.classList.remove('generating');
    sendIcon.textContent = '➤';
    currentBotBubble = null;
    currentBotText = '';
    inputEl.focus();
}

function scrollToBottom() {
    chatContainer.scrollTop = chatContainer.scrollHeight;
}

// === Auto-resize textarea ===
function autoResize() {
    inputEl.style.height = 'auto';
    inputEl.style.height = Math.min(inputEl.scrollHeight, 160) + 'px';
}

// === Xóa hội thoại ===
function clearChat() {
    if (isGenerating) return;
    history = [];
    messagesEl.innerHTML = `
        <div class="welcome">
            <div class="welcome-icon">✨</div>
            <h2>Chào mừng đến với My AI</h2>
            <p>AI này chạy hoàn toàn trên trình duyệt của bạn. Không máy chủ, không API, không ai theo dõi.</p>
        </div>`;
    worker?.postMessage({ type: 'reset' });
}

// === Gắn sự kiện ===
inputEl.addEventListener('input', autoResize);
inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});
sendBtn.addEventListener('click', sendMessage);
clearBtn.addEventListener('click', clearChat);

// === Chạy ===
initWorker();
