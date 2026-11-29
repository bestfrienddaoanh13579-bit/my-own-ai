/**
 * worker.js — "Bộ não" AI thật sử dụng Transformers.js (WebGPU)
 */

// Import thư viện Transformers.js trực tiếp từ CDN
import { pipeline, TextStreamer } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.0';

let generator = null;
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

// --- Khởi tạo AI ---
async function handleInit() {
    post({ type: 'status', text: 'Đang tải mô hình AI (có thể mất 1-2 phút)...' });

    try {
        // Sử dụng mô hình SmolLM2 cực nhỏ (360M tham số) để test WebGPU
        // Lượng tử hóa q4f16 giúp mô hình nhẹ đi đáng kể, tải nhanh hơn
        generator = await pipeline('text-generation', 'HuggingFaceTB/SmolLM2-360M-Instruct', {
            device: 'webgpu', // Bắt buộc dùng WebGPU để có tốc độ tốt
            dtype: 'q4f16',   // Lượng tử hóa 4-bit
            progress_callback: (progress) => {
                if (progress.status === 'progress') {
                    const percent = Math.round(progress.progress);
                    post({ type: 'status', text: `Đang tải AI: ${percent}%` });
                }
            }
        });

        isReady = true;
        post({ type: 'ready' });
        post({ type: 'status', text: 'Sẵn sàng' });

    } catch (error) {
        console.error(error);
        // Nếu máy không hỗ trợ WebGPU, báo lỗi
        if (error.message.includes('webgpu')) {
            post({ type: 'error', message: 'Trình duyệt của bạn không hỗ trợ WebGPU. Hãy dùng Chrome/Edge phiên bản mới.' });
        } else {
            post({ type: 'error', message: 'Lỗi tải mô hình: ' + error.message });
        }
    }
}

// --- Sinh câu trả lời bằng AI thật ---
async function handleGenerate(messages) {
    if (!isReady || !generator) {
        post({ type: 'error', message: 'Mô hình chưa sẵn sàng.' });
        return;
    }

    // 1. Định dạng lại lịch sử chat theo chuẩn của mô hình (ChatML)
    // SmolLM2 yêu cầu định dạng: <|im_start|>role\ncontent<|im_end|>
    let prompt = "";
    for (const msg of messages) {
        prompt += `<|im_start|>${msg.role}\n${msg.content}<|im_end|>\n`;
    }
    prompt += `<|im_start|>assistant\n`;

    // 2. Tạo TextStreamer để hứng từng token AI nhả ra và gửi về UI
    const streamer = new TextStreamer(generator.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (text) => {
            // Gửi từng chữ về cho giao diện
            post({ type: 'token', text: text });
        }
    });

    // 3. Kích hoạt AI sinh chữ
    await generator(prompt, {
        max_new_tokens: 256, // Độ dài câu trả lời tối đa
        temperature: 0.7,    // Độ sáng tạo (0.0 - 1.0)
        do_sample: true,
        streamer: streamer
    });

    post({ type: 'done' });
}

// --- Reset ---
function handleReset() {
    // Transformers.js pipeline tự động quản lý bộ nhớ, không cần xóa thủ công
    post({ type: 'status', text: 'Đã xóa hội thoại' });
}

// --- Tiện ích ---
function post(data) {
    self.postMessage(data);
}
