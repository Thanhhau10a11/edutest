const dns = require('dns');
try {
  dns.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']);
} catch (e) {}

const SUPERSCRIPT_MAP = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', 'n': 'ⁿ'
};

const SUBSCRIPT_MAP = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '⁴',
  '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
  'a': 'ₐ', 'e': 'ₑ', 'i': 'ᵢ', 'j': 'ⱼ', 'k': 'ₖ',
  'n': 'ₙ', 'm': 'ₘ', 'o': 'ₒ', 'p': 'ₚ', 'r': 'ᵣ',
  's': 'ₛ', 't': 'ₜ', 'u': 'ᵤ', 'v': 'ᵥ', 'x': 'ₓ'
};

function normalizeMathOutput(input) {
  if (!input) return '';
  let text = String(input);

  // Gỡ bao LaTeX \( ... \), \[ ... \], $$ ... $$, $ ... $
  text = text.replace(/\\\(([\s\S]*?)\\\)/g, '$1');
  text = text.replace(/\\\[([\s\S]*?)\\\]/g, '$1');
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, '$1');
  text = text.replace(/\$([^$\n]+?)\$/g, '$1');

  // Xử lý \text{...}, \mathrm{...}, \mathbf{...}
  text = text.replace(/\\(?:text|mathrm|mathbf|mathit|textbf)\{([^{}]*)\}/g, '$1');

  // Số mũ ^{...} và ^2, ^3 (chạy TRƯỚC \frac và \sqrt để tháo dấu ngoặc nhọn lồng nhau)
  text = text.replace(/\^\{([^{}]+)\}/g, (_, exp) => {
    const chars = exp.trim().split('');
    if (chars.every((c) => SUPERSCRIPT_MAP[c])) {
      return chars.map((c) => SUPERSCRIPT_MAP[c]).join('');
    }
    return `^(${exp.trim()})`;
  });
  text = text.replace(/\^([0-9+\-=n])/g, (_, exp) => SUPERSCRIPT_MAP[exp] || `^${exp}`);

  // Chỉ số dưới _{...} và _1, _2 (chạy TRƯỚC \frac và \sqrt)
  text = text.replace(/([a-zA-Z0-9Δ)])_\{([^{}]+)\}/g, (_, base, sub) => {
    const chars = sub.trim().split('');
    if (chars.every((c) => SUBSCRIPT_MAP[c] || c === ',')) {
      return base + chars.map((c) => (c === ',' ? ',' : SUBSCRIPT_MAP[c])).join('');
    }
    return `${base}_(${sub.trim()})`;
  });
  text = text.replace(/([a-zA-ZΔ)])_([0-9nmkijx]+)/g, (_, base, sub) => {
    const chars = sub.split('');
    if (chars.every((c) => SUBSCRIPT_MAP[c])) {
      return base + chars.map((c) => SUBSCRIPT_MAP[c]).join('');
    }
    return `${base}_${sub}`;
  });

  // Xử lý căn bậc 2 & bậc 3: \sqrt{x}, \sqrt[3]{x} (chạy TRƯỚC \frac)
  text = text.replace(/\\sqrt\[3\]\{([^{}]+)\}/g, (_, inner) => {
    const c = inner.trim();
    return c.length > 2 ? `∛(${c})` : `∛${c}`;
  });
  for (let i = 0; i < 3; i++) {
    text = text.replace(/\\sqrt\{([^{}]+)\}/g, (_, inner) => {
      const c = inner.trim();
      return /[+\-\s*/]/.test(c) ? `√(${c})` : `√${c}`;
    });
  }
  text = text.replace(/\\sqrt\s+([a-zA-Z0-9Δ]+)/g, '√$1');

  // Xử lý phân số \frac{a}{b} (sau khi đã tháo hết ngoặc nhọn con của mũ, chỉ số dưới và căn)
  for (let i = 0; i < 4; i++) {
    text = text.replace(/\\(?:d|t)?frac\{([^{}]+)\}\{([^{}]+)\}/g, (_, num, den) => {
      const n = num.trim();
      const d = den.trim();
      const nWrap = /[+\-\s]/.test(n) && !/^\(.*\)$/.test(n) ? `(${n})` : n;
      const dWrap = /[+\-\s*/]/.test(d) && !/^\(.*\)$/.test(d) ? `(${d})` : d;
      return `${nWrap}/${dWrap}`;
    });
  }

  // Ký hiệu toán học LaTeX phổ biến
  const replacements = [
    [/\\Delta\b/g, 'Δ'],
    [/\\delta\b/g, 'δ'],
    [/\\alpha\b/g, 'α'],
    [/\\beta\b/g, 'β'],
    [/\\gamma\b/g, 'γ'],
    [/\\theta\b/g, 'θ'],
    [/\\lambda\b/g, 'λ'],
    [/\\pi\b/g, 'π'],
    [/\\pm\b/g, '±'],
    [/\\mp\b/g, '∓'],
    [/\\times\b/g, '×'],
    [/\\cdot\b/g, '·'],
    [/\\div\b/g, '÷'],
    [/\\leq\b|\\le\b/g, '≤'],
    [/\\geq\b|\\ge\b/g, '≥'],
    [/\\neq\b|\\ne\b/g, '≠'],
    [/\\approx\b/g, '≈'],
    [/\\in\b/g, '∈'],
    [/\\notin\b/g, '∉'],
    [/\\subset\b/g, '⊂'],
    [/\\cup\b/g, '∪'],
    [/\\cap\b/g, '∩'],
    [/\\emptyset\b|\\varnothing\b/g, '∅'],
    [/\\infty\b/g, '∞'],
    [/\\forall\b/g, '∀'],
    [/\\exists\b/g, '∃'],
    [/\\Leftrightarrow\b|\\iff\b/g, '⇔'],
    [/\\Rightarrow\b|\\implies\b/g, '⇒'],
    [/\\rightarrow\b|\\to\b/g, '→'],
    [/\\perp\b/g, '⊥'],
    [/\\parallel\b/g, '∥'],
    [/\\angle\b|\\widehat\b/g, '∠'],
    [/\\triangle\b/g, '△'],
    [/\\circ\b/g, '°'],
    [/\\int\b/g, '∫'],
    [/\\sum\b/g, '∑'],
    [/\\mathbb\{R\}/g, 'ℝ'],
    [/\\mathbb\{Z\}/g, 'ℤ'],
    [/\\mathbb\{N\}/g, 'ℕ'],
    [/\\left\s*([()[\]|])/g, '$1'],
    [/\\right\s*([()[\]|])/g, '$1'],
    [/\\\{/g, '{'],
    [/\\\}/g, '}'],
    [/\\,/g, ' '],
    [/\\;/g, ' ']
  ];

  for (const [regex, rep] of replacements) {
    text = text.replace(regex, rep);
  }

  // Số mũ ^{...} và ^2, ^3
  text = text.replace(/\^\{([^{}]+)\}/g, (_, exp) => {
    const chars = exp.trim().split('');
    if (chars.every((c) => SUPERSCRIPT_MAP[c])) {
      return chars.map((c) => SUPERSCRIPT_MAP[c]).join('');
    }
    return `^(${exp.trim()})`;
  });
  text = text.replace(/\^([0-9+\-=n])/g, (_, exp) => SUPERSCRIPT_MAP[exp] || `^${exp}`);

  // Chỉ số dưới _{...} và _1, _2
  text = text.replace(/([a-zA-Z0-9Δ)])_\{([^{}]+)\}/g, (_, base, sub) => {
    const chars = sub.trim().split('');
    if (chars.every((c) => SUBSCRIPT_MAP[c] || c === ',')) {
      return base + chars.map((c) => (c === ',' ? ',' : SUBSCRIPT_MAP[c])).join('');
    }
    return `${base}_(${sub.trim()})`;
  });
  text = text.replace(/([a-zA-ZΔ)])_([0-9nmkijx]+)/g, (_, base, sub) => {
    const chars = sub.split('');
    if (chars.every((c) => SUBSCRIPT_MAP[c])) {
      return base + chars.map((c) => SUBSCRIPT_MAP[c]).join('');
    }
    return `${base}_${sub}`;
  });

  return text;
}

const chatAI = async (req, res) => {
  try {
    const { message, history = [], userRole, userName } = req.body;

    if (!message || !String(message).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập nội dung tin nhắn',
        data: null,
        errors: null,
        timestamp: new Date().toISOString()
      });
    }

    const apiKey = process.env.GROQ_API_KEY;
    const geminiApiKey = process.env.GEMINI_API_KEY;

    if (!apiKey && !geminiApiKey) {
      return res.status(500).json({
        success: false,
        message: 'Hệ thống AI chưa được cấu hình phím API',
        data: null,
        errors: null,
        timestamp: new Date().toISOString()
      });
    }

    const roleContext =
      userRole === 'teacher' || userRole === 'admin'
        ? `Người dùng hiện tại là ${userRole === 'admin' ? 'Quản trị viên' : 'Giáo viên'} (${userName || 'Giáo viên/Admin'}). Hãy hỗ trợ soạn câu hỏi trắc nghiệm (có 4 phương án A, B, C, D, chỉ rõ Đáp án đúng và Giải thích chi tiết), gợi ý cấu trúc đề thi, chuẩn hóa công thức toán học để copy thẳng vào ngân hàng câu hỏi, và hướng dẫn sử dụng hệ thống EduTest.`
        : `Người dùng hiện tại là Học sinh (${userName || 'Học sinh'}). Hãy đóng vai trò gia sư AI tận tâm: giải thích kiến thức học tập (Toán, Lý, Hóa, Sinh, Anh, Văn, Sử, Địa, Tin...), hướng dẫn phương pháp giải bài tập dễ hiểu, ôn tập kiến thức và giải đáp thắc mắc về cách làm bài thi trực tuyến, tích lũy xu thưởng (10 xu/câu đúng, thưởng thêm 50 xu khi đạt điểm tối đa) và điểm thành tích (5 điểm/câu đúng) trên EduTest.`;

    const systemPrompt = `Bạn là Trợ lý AI thông minh của hệ thống thi trực tuyến & giám sát thời gian thực EduTest.
${roleContext}

QUY TẮC ĐỊNH DẠNG CÔNG THỨC TOÁN HỌC & CÂU HỎI (BẮT BUỘC TUÂN THỦ):
1. TUYỆT ĐỐI KHÔNG dùng ký pháp LaTeX thô như \\( ... \\), \\[ ... \\], $$ ... $$, \\frac{a}{b}, \\sqrt{x}, hay thẻ HTML <br>.
2. BẮT BUỘC viết tất cả công thức toán bằng ký hiệu Unicode chuẩn, đẹp và dễ đọc trực tiếp:
   - Số mũ & chỉ số dưới: viết x², x³, xⁿ, x₁, x₂ (ví dụ: ax² + bx + c = 0, x₁ + x₂ = -b/a, x₁·x₂ = c/a).
   - Căn thức & biệt thức: viết Δ = b² - 4ac, Δ' = b'² - ac, √Δ, √(x + 1), ∛x.
   - Ký hiệu toán học: ±, ×, ·, ÷, ≤, ≥, ≠, ≈, ∈, ∉, ⊂, ∪, ∩, ∅, ∞, π, α, β, γ, Δ, ⇒, ⇔, ∀, ∃, ∫, ∑, ∠, ⊥, ∥, °.
   - Phân số: viết gọn rõ ràng như (-b ± √Δ) / (2a) hoặc -b / (2a).
3. Khi soạn câu hỏi trắc nghiệm để Giáo viên / Admin đưa vào Ngân hàng câu hỏi, hãy trình bày đúng chuẩn sau cho mỗi câu:
   Câu 1: [Nội dung câu hỏi rõ ràng, công thức Unicode đẹp]
   A. [Nội dung đáp án A]
   B. [Nội dung đáp án B]
   C. [Nội dung đáp án C]
   D. [Nội dung đáp án D]
   Đáp án đúng: [A/B/C/D]
   Giải thích: [Lời giải ngắn gọn, dễ hiểu]`;

    // Chuẩn bị lịch sử hội thoại (giới hạn 10 tin nhắn gần nhất để tối ưu token)
    const sanitizedHistory = Array.isArray(history)
      ? history
          .filter((item) => item && (item.role === 'user' || item.role === 'assistant') && item.content)
          .slice(-10)
          .map((item) => ({
            role: item.role,
            content: String(item.content)
          }))
      : [];

    const messagesPayload = [
      {
        role: 'system',
        content: systemPrompt
      },
      ...sanitizedHistory,
      {
        role: 'user',
        content: String(message).trim()
      }
    ];

    const modelsToTry = [
      process.env.GROQ_MODEL,
      'groq/compound-mini',
      'groq/compound',
      'openai/gpt-oss-120b',
      'openai/gpt-oss-20b',
      'qwen/qwen3.6-27b',
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant'
    ].filter((m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx);

    let lastError = '';

    if (apiKey) {
      for (const model of modelsToTry) {
        try {
          const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              model: model,
              messages: messagesPayload,
              temperature: 0.6,
            })
          });

          if (response.ok) {
            const data = await response.json();
            const rawReply = data.choices?.[0]?.message?.content || 'Tôi không có câu trả lời lúc này.';
            const reply = normalizeMathOutput(rawReply);
            return res.json({
              success: true,
              message: 'Phản hồi từ AI thành công',
              reply,
              model,
              data: {
                reply,
                model
              },
              errors: null,
              timestamp: new Date().toISOString()
            });
          } else {
            lastError = await response.text();
            console.warn(`Groq model ${model} failed (${response.status}):`, lastError);
          }
        } catch (err) {
          lastError = err.message;
          console.warn(`Error calling Groq model ${model}:`, err.message);
        }
      }
    }

    // Fallback sang Gemini API nếu tất cả model Groq đều lỗi và có GEMINI_API_KEY
    if (geminiApiKey) {
      try {
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiApiKey}`;
        const geminiResponse = await fetch(geminiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: systemPrompt }]
            },
            contents: [
              ...sanitizedHistory.map((m) => ({
                role: m.role === 'assistant' ? 'model' : 'user',
                parts: [{ text: m.content }]
              })),
              {
                role: 'user',
                parts: [{ text: String(message).trim() }]
              }
            ]
          })
        });

        if (geminiResponse.ok) {
          const geminiData = await geminiResponse.json();
          const rawReply =
            geminiData.candidates?.[0]?.content?.parts?.[0]?.text ||
            'Tôi không có câu trả lời lúc này.';
          const reply = normalizeMathOutput(rawReply);
          return res.json({
            success: true,
            message: 'Phản hồi từ Gemini AI thành công',
            reply,
            model: 'gemini-2.0-flash',
            data: {
              reply,
              model: 'gemini-2.0-flash'
            },
            errors: null,
            timestamp: new Date().toISOString()
          });
        } else {
          lastError = await geminiResponse.text();
          console.warn('Gemini fallback failed:', lastError);
        }
      } catch (geminiErr) {
        lastError = geminiErr.message;
        console.warn('Error calling Gemini API:', geminiErr.message);
      }
    }

    return res.status(500).json({
      success: false,
      message: 'Không thể kết nối tới các model AI hiện tại',
      error: lastError,
      data: null,
      errors: lastError,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: 'Lỗi hệ thống khi xử lý AI Chatbot',
      data: null,
      errors: error.message,
      timestamp: new Date().toISOString()
    });
  }
};

const StudentService = require('../services/student.service');

async function callEduTestLLM({ systemPrompt, userPrompt, temperature = 0.5 }) {
  const apiKey = process.env.GROQ_API_KEY;
  const geminiApiKey = process.env.GEMINI_API_KEY;

  const modelsToTry = [
    process.env.GROQ_MODEL,
    'groq/compound-mini',
    'llama-3.3-70b-versatile',
    'llama-3.1-8b-instant'
  ].filter((m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx);

  if (apiKey) {
    for (const model of modelsToTry) {
      try {
        const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt }
            ],
            temperature
          })
        });
        if (resp.ok) {
          const data = await resp.json();
          const raw = data.choices?.[0]?.message?.content;
          if (raw) return { text: normalizeMathOutput(raw), model };
        }
      } catch (e) {}
    }
  }

  if (geminiApiKey) {
    try {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiApiKey}`;
      const resp = await fetch(geminiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }]
        })
      });
      if (resp.ok) {
        const data = await resp.json();
        const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (raw) return { text: normalizeMathOutput(raw), model: 'gemini-2.0-flash' };
      }
    } catch (e) {}
  }

  return null;
}

/**
 * POST /api/v1/chat/explain-question
 * AI giải thích đáp án theo 3 chế độ: short (ngắn gọn), detailed (chi tiết), step_by_step (từng bước)
 */
const explainQuestionAI = async (req, res) => {
  try {
    const {
      question_content = '',
      options = [],
      correct_option = '',
      selected_option = '',
      existing_explanation = '',
      mode = 'short'
    } = req.body || {};

    if (!question_content || !String(question_content).trim()) {
      return res.status(400).json({ success: false, message: 'Thiếu nội dung câu hỏi' });
    }

    const modeMap = {
      short: {
        label: 'Giải thích ngắn gọn',
        instruction: 'Giải thích thật ngắn gọn trong 2–3 câu súc tích, chỉ thẳng lý do đáp án đúng và công thức/kiến thức cốt lõi.'
      },
      detailed: {
        label: 'Giải thích chi tiết',
        instruction: 'Giải thích đầy đủ bản chất kiến thức, phân tích vì sao đáp án đúng là chính xác và chỉ ra lỗi sai phổ biến ở các phương án nhiễu.'
      },
      step_by_step: {
        label: 'Hướng dẫn từng bước',
        instruction: 'Trình bày theo từng bước đánh số rõ ràng (Bước 1, Bước 2, Bước 3...) để học sinh dễ dàng tự giải lại dạng bài này.'
      }
    };

    const chosenMode = modeMap[mode] || modeMap.short;
    const optionsText = Array.isArray(options)
      ? options.map((o) => `${o.option_key || o.key || ''}. ${o.content || ''}`).join('\n')
      : '';

    const systemPrompt =
      'Bạn là gia sư AI EduTest tận tâm, giảng bài bằng tiếng Việt chuẩn mực, dễ hiểu. ' +
      'KHÔNG dùng cú pháp LaTeX rườm rà ($...$, \\frac); viết trực tiếp ký hiệu toán học Unicode đẹp mắt (x², √x, Δ, ≤, ≥, ⇒, π). ' +
      chosenMode.instruction;

    const userPrompt = [
      `Câu hỏi: ${question_content}`,
      optionsText ? `Các lựa chọn:\n${optionsText}` : '',
      correct_option ? `Đáp án đúng: ${correct_option}` : '',
      selected_option ? `Học sinh đã chọn: ${selected_option}` : '',
      existing_explanation ? `Gợi ý gốc từ giáo viên: ${existing_explanation}` : ''
    ]
      .filter(Boolean)
      .join('\n\n');

    const llmResult = await callEduTestLLM({ systemPrompt, userPrompt, temperature: 0.4 });

    let explanation = llmResult?.text;
    let usedModel = llmResult?.model || 'fallback-tutor';

    if (!explanation) {
      if (mode === 'step_by_step') {
        explanation =
          `Bước 1: Đọc kỹ yêu cầu câu hỏi và xác định dữ kiện chính.\n` +
          `Bước 2: So sánh với kiến thức trọng tâm${existing_explanation ? ` (${existing_explanation})` : ''}.\n` +
          `Bước 3: Đối chiếu các phương án và chọn đáp án đúng là ${correct_option || 'đáp án được đánh dấu xanh'}.`;
      } else if (mode === 'detailed') {
        explanation =
          `Đáp án chính xác là ${correct_option || 'phương án đúng'}. ` +
          `${existing_explanation || 'Hãy xem lại định nghĩa và công thức liên quan đến chủ đề câu hỏi này để tránh nhầm lẫn với các phương án nhiễu.'}` +
          (selected_option && selected_option !== correct_option
            ? `\nLưu ý: Bạn đã chọn ${selected_option}, hãy so sánh kỹ điều kiện đề bài để rút kinh nghiệm cho lần sau.`
            : '');
      } else {
        explanation =
          existing_explanation ||
          `Đáp án đúng là ${correct_option || 'phương án được đánh dấu'}. Hãy ghi nhớ quy tắc cốt lõi của dạng bài này để xử lý nhanh hơn.`;
      }
    }

    return res.json({
      success: true,
      message: `AI đã tạo ${chosenMode.label}`,
      data: {
        mode,
        mode_label: chosenMode.label,
        explanation,
        model: usedModel
      },
      errors: null,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('[explainQuestionAI]', error);
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi tạo giải thích AI',
      data: null,
      errors: error.message
    });
  }
};

/**
 * POST /api/v1/chat/study-roadmap
 * AI phân tích lỗ hổng kiến thức & tạo lộ trình ôn tập cá nhân hóa cho học sinh
 */
const generateStudyRoadmapAI = async (req, res) => {
  try {
    const studentId = req.user.id;
    const classId = req.user.class_id;

    const [dashboard, recovery] = await Promise.all([
      StudentService.getStudentDashboard(studentId, classId),
      StudentService.getRecoveryQuestions(studentId)
    ]);

    const weakTopics = dashboard.weak_topics || [];
    const pendingMistakes = (recovery.questions || []).filter((q) => !q.is_recovered);

    // Deterministic smart fallback roadmap built from real student DB data
    const buildFallbackRoadmap = () => {
      const steps = [];
      if (pendingMistakes.length > 0) {
        steps.push({
          step: 1,
          title: `Ôn tập & sửa dứt điểm ${pendingMistakes.length} câu từng làm sai`,
          topic: weakTopics[0]?.topic || 'Phục hồi kiến thức',
          difficulty: 'nhan_biet',
          recommended_questions: Math.min(pendingMistakes.length, 10),
          action_type: 'recovery',
          goal: 'Nắm vững lại các lỗi sai gần nhất để không lặp lại trong bài kiểm tra tới.'
        });
      }
      weakTopics.slice(0, 3).forEach((wt, idx) => {
        const diff = wt.accuracy < 45 ? 'nhan_biet' : wt.accuracy < 70 ? 'thong_hieu' : 'van_dung';
        steps.push({
          step: steps.length + 1,
          title: `Củng cố chủ đề: ${wt.topic}`,
          topic: wt.topic,
          difficulty: diff,
          recommended_questions: 5 + idx * 2,
          action_type: 'practice',
          goal: `Tỷ lệ đúng hiện tại là ${wt.accuracy}% (${wt.correct}/${wt.total}). Mục tiêu nâng lên trên 80%.`
        });
      });
      if (steps.length === 0) {
        steps.push(
          {
            step: 1,
            title: 'Khởi động ôn tập mức Thông hiểu',
            topic: 'all',
            difficulty: 'thong_hieu',
            recommended_questions: 5,
            action_type: 'practice',
            goal: 'Hệ thống hóa kiến thức nền tảng và làm quen nhịp độ làm bài.'
          },
          {
            step: 2,
            title: 'Thử sức câu hỏi Vận dụng',
            topic: 'all',
            difficulty: 'van_dung',
            recommended_questions: 5,
            action_type: 'practice',
            goal: 'Nâng cao kỹ năng phân tích và đạt mục tiêu trên 8.5 điểm.'
          }
        );
      }
      return {
        summary:
          dashboard.overview.completed_exams > 0
            ? `Điểm trung bình hiện tại của bạn là ${dashboard.overview.average_score}/10 (tỷ lệ đúng ${dashboard.overview.accuracy_rate}%). ` +
              (weakTopics.length > 0
                ? `Bạn cần ưu tiên củng cố ${weakTopics.length} chủ đề còn yếu, đặc biệt là "${weakTopics[0].topic}".`
                : 'Kết quả hiện tại rất ổn định! Hãy luyện thêm các câu mức Vận dụng để bứt phá điểm 9–10.')
            : 'Bạn chưa có nhiều bài làm. Hãy bắt đầu với bài luyện tập tổng hợp để hệ thống đo lường điểm mạnh và điểm yếu của bạn!',
        weak_areas: weakTopics.slice(0, 4).map((w) => ({
          topic: w.topic,
          accuracy: w.accuracy,
          wrong_count: w.wrong,
          advice: w.accuracy < 50 ? 'Cần ôn lại lý thuyết cơ bản trước khi làm bài tập.' : 'Nên luyện thêm 5–10 câu trắc nghiệm mức Thông hiểu.'
        })),
        roadmap_steps: steps
      };
    };

    const fallback = buildFallbackRoadmap();

    const systemPrompt =
      'Bạn là chuyên gia cố vấn học tập AI của nền tảng EduTest. ' +
      'Hãy phân tích dữ liệu học tập của học sinh và TRẢ VỀ DUY NHẤT một JSON hợp lệ (không bọc markdown ```json, không giải thích thừa) theo cấu trúc:\n' +
      '{"summary":"Nhận xét tổng quan 2-3 câu","weak_areas":[{"topic":"Tên chủ đề","accuracy":50,"wrong_count":2,"advice":"Lời khuyên ngắn"}],"roadmap_steps":[{"step":1,"title":"Tiêu đề bước ôn","topic":"Tên chủ đề hoặc all","difficulty":"nhan_biet|thong_hieu|van_dung|van_dung_cao","recommended_questions":5,"action_type":"recovery|practice","goal":"Mục tiêu cụ thể"}]}';

    const userPrompt = JSON.stringify({
      student_name: dashboard.student.full_name,
      overview: dashboard.overview,
      weak_topics: weakTopics.slice(0, 5),
      pending_mistakes_count: pendingMistakes.length,
      sample_wrong_questions: pendingMistakes.slice(0, 5).map((q) => q.content)
    });

    const llmResult = await callEduTestLLM({ systemPrompt, userPrompt, temperature: 0.4 });
    let roadmap = fallback;
    let usedModel = 'smart-analyzer';

    if (llmResult?.text) {
      try {
        const cleaned = llmResult.text.replace(/```json|```/gi, '').trim();
        const jsonStart = cleaned.indexOf('{');
        const jsonEnd = cleaned.lastIndexOf('}');
        if (jsonStart !== -1 && jsonEnd > jsonStart) {
          const parsed = JSON.parse(cleaned.slice(jsonStart, jsonEnd + 1));
          if (parsed && typeof parsed.summary === 'string' && Array.isArray(parsed.roadmap_steps) && parsed.roadmap_steps.length > 0) {
            roadmap = {
              summary: parsed.summary,
              weak_areas: Array.isArray(parsed.weak_areas) ? parsed.weak_areas : fallback.weak_areas,
              roadmap_steps: parsed.roadmap_steps
            };
            usedModel = llmResult.model;
          }
        }
      } catch (parseErr) {
        // Use clean fallback if LLM returned non-JSON
      }
    }

    return res.json({
      success: true,
      message: 'AI đã phân tích lỗ hổng kiến thức và tạo lộ trình ôn tập',
      data: {
        ...roadmap,
        model: usedModel,
        generated_at: new Date().toISOString()
      },
      errors: null,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('[generateStudyRoadmapAI]', error);
    return res.status(500).json({
      success: false,
      message: 'Lỗi khi tạo lộ trình ôn tập AI',
      data: null,
      errors: error.message
    });
  }
};

module.exports = { chatAI, explainQuestionAI, generateStudyRoadmapAI };
