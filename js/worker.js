/**
 * worker.js — "Bộ não" AI của dự án.
 * Hiện tại: giả lập để kiểm tra luồng.
 * Sau này: sẽ nạp mô hình ONNX/WebLLM thật vào đây.
 *
 * GIAO THỨC (Protocol):
 *  Main → Worker : { type: 'init' }
 *                  { type: 'generate', messages: [{role, content}, ...] }
 *                  { type: 'reset' }
 *  Worker → Main : { type: 'status', text }
 *                  { type: 'ready' }
 *                  { type: 'token', text }       // stream từng phần
 *                  { type: 'done' }
 *                  { type: 'error', message }
 */

let isReady = false;

// --- Lắng nghe lệnh từ luồng chính ---
self.onmessage = async (event) => {
    const { type, messages } = event.data;

    try {
        switch (type) {
            case 'init':
                await handleInit();
                break;
            case 'generate':
                await handleGenerate(messages);
                break;
            case 'reset':
                handleReset();
                break;
            default:
                console.warn('[worker] Lệnh không xác định:', type);
        }
    } catch (err) {
        post({ type: 'error', message: err.message || String(err) });
    }
};

// --- Khởi tạo ---
async function handleInit() {
    post({ type: 'status', text: 'Đang tải mô hình…' });

    // GIẢ LẬP: chờ 1.5s. Sau này thay bằng:
    //   await pipeline('text-generation', 'model-cua-ban', { device: 'webgpu' });
    await sleep(1500);

    isReady = true;
    post({ type: 'ready' });
    post({ type: 'status', text: 'Sẵn sàng' });
}

// --- Sinh câu trả lời (GIẢ LẬP) ---
async function handleGenerate(messages) {
    if (!isReady) {
        post({ type: 'error', message: 'Mô hình chưa sẵn sàng.' });
        return;
    }

    // Lấy tin nhắn cuối của người dùng
    const lastUser = [...messages].reverse().find(m => m.role === 'user');
    const userText = lastUser?.content || '';

    // Câu trả lời giả lập — sau này thay bằng suy luận AI thật
    const reply = `Tôi là bản giả lập. Bạn vừa nói: "${userText}". ` +
        `Khi AI thật được nạp vào worker.js, câu trả lời này sẽ do mô hình sinh ra. ` +
        `Kiến trúc Web Worker đã hoạt động chính xác! 🎉`;

    // Stream từng từ để mô phỏng đúng hành vi AI thật
    const tokens = reply.match(/\S+\s*/g) || [reply];
    for (const token of tokens) {
        post({ type: 'token', text: token });
        await sleep(40 + Math.random() * 60);
    }

    post({ type: 'done' });
}

// --- Reset ---
function handleReset() {
    // Sau này: xóa cache hội thoại trong mô hình nếu cần
    post({ type: 'status', text: 'Đã xóa hội thoại' });
}

// --- Tiện ích ---
function post(data) {
    self.postMessage(data);
}
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
