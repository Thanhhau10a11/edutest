/**
 * Shared Auto-Grading Helper for all 3 EduTest Question Types (Chuẩn Bộ GD&ĐT 2025):
 *  - single_choice: 4 options A, B, C, D -> 100% points if selected_option_id === correctOptionId
 *  - true_false:    4 statements a, b, c, d -> GDPT 2018 partial credit scale:
 *                   1/4 right = 10%, 2/4 right = 25%, 3/4 right = 50%, 4/4 right = 100%
 *  - short_answer:  text/number input -> smart match against accepted variants separated by '|'
 */

function parseNumericToken(str) {
  const s = String(str || '').trim().replace(/\s+/g, '').replace(',', '.');
  if (!s) return null;
  if (/^[+-]?\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  // Simple fraction a/b
  const fracMatch = s.match(/^([+-]?\d+(?:\.\d+)?)\/([+-]?\d+(?:\.\d+)?)$/);
  if (fracMatch) {
    const den = Number(fracMatch[2]);
    if (den !== 0) {
      const val = Number(fracMatch[1]) / den;
      return Number.isFinite(val) ? val : null;
    }
  }
  return null;
}

function normalizeShortText(str) {
  return String(str || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function isShortAnswerCorrect(studentAnswer, correctAnswerSpec) {
  const studentRaw = String(studentAnswer ?? '').trim();
  const specRaw = String(correctAnswerSpec ?? '').trim();
  if (!studentRaw || !specRaw) return false;

  const variants = specRaw
    .split(/[|;]/)
    .map((v) => v.trim())
    .filter(Boolean);

  const studentNorm = normalizeShortText(studentRaw);
  const studentNum = parseNumericToken(studentRaw);

  for (const variant of variants) {
    if (normalizeShortText(variant) === studentNorm) {
      return true;
    }
    // Also match comma vs dot decimal strings directly
    if (
      normalizeShortText(variant).replace(/,/g, '.') ===
      studentNorm.replace(/,/g, '.')
    ) {
      return true;
    }
    const varNum = parseNumericToken(variant);
    if (studentNum !== null && varNum !== null && Math.abs(studentNum - varNum) < 1e-6) {
      return true;
    }
  }

  return false;
}

/**
 * Parse student's true/false choices object: { [optionId_or_key]: boolean }
 */
function parseTrueFalseChoices(raw) {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {}
  }
  return {};
}

/**
 * Evaluate a single question of any type (`single_choice` | `true_false` | `short_answer`)
 * @returns {{ isCorrect: boolean, pointsRatio: number, pointsEarned: number, selectedOptionId: number|null, answerText: string|null, tfBreakdown: any[]|null }}
 */
function gradeQuestionItem({ question, options = [], answerPayload = {}, maxPoints = 1.0 }) {
  const qType = question.question_type || 'single_choice';
  const pts = Number(maxPoints) || Number(question.points) || 1.0;

  if (qType === 'short_answer') {
    const rawAns =
      answerPayload?.answer_text !== undefined && answerPayload?.answer_text !== null
        ? String(answerPayload.answer_text).trim()
        : '';
    const expected = question.correct_answer_text || '';
    const isCorrect = isShortAnswerCorrect(rawAns, expected);
    return {
      isCorrect,
      pointsRatio: isCorrect ? 1 : 0,
      pointsEarned: isCorrect ? pts : 0,
      selectedOptionId: null,
      answerText: rawAns || null,
      tfBreakdown: null
    };
  }

  if (qType === 'true_false') {
    const tfMap = parseTrueFalseChoices(
      answerPayload?.tf_answers ?? answerPayload?.answer_text
    );
    const rawStmtList = Array.isArray(options) ? options : [];
    const stmtList = [...rawStmtList].sort((a, b) =>
      String(a.option_key || '').localeCompare(String(b.option_key || ''))
    );
    const totalStmts = stmtList.length;

    if (totalStmts === 0) {
      return {
        isCorrect: false,
        pointsRatio: 0,
        pointsEarned: 0,
        selectedOptionId: null,
        answerText: Object.keys(tfMap).length > 0 ? JSON.stringify(tfMap) : null,
        tfBreakdown: []
      };
    }

    let matchedCount = 0;
    let answeredAny = false;
    const normalizedStore = {};
    const tfBreakdown = stmtList.map((opt, idx) => {
      const optIdKey = String(opt.id);
      const optLetterKey = String(opt.option_key || String.fromCharCode(97 + idx)).toLowerCase();
      let chosenVal = undefined;

      if (tfMap[opt.id] !== undefined && tfMap[opt.id] !== null) {
        chosenVal = Boolean(tfMap[opt.id]);
      } else if (tfMap[optIdKey] !== undefined && tfMap[optIdKey] !== null) {
        chosenVal = Boolean(tfMap[optIdKey]);
      } else if (tfMap[optLetterKey] !== undefined && tfMap[optLetterKey] !== null) {
        chosenVal = Boolean(tfMap[optLetterKey]);
      } else if (tfMap[optLetterKey.toUpperCase()] !== undefined && tfMap[optLetterKey.toUpperCase()] !== null) {
        chosenVal = Boolean(tfMap[optLetterKey.toUpperCase()]);
      }

      if (chosenVal !== undefined) {
        answeredAny = true;
        normalizedStore[optIdKey] = chosenVal;
      }

      const expectedBool = Boolean(opt.is_correct);
      const isStmtRight = chosenVal !== undefined && chosenVal === expectedBool;
      if (isStmtRight) matchedCount += 1;

      return {
        option_id: opt.id,
        option_key: optLetterKey,
        content: opt.content,
        expected: expectedBool,
        correct_choice: expectedBool,
        selected: chosenVal === undefined ? null : chosenVal,
        student_choice: chosenVal === undefined ? null : chosenVal,
        is_stmt_correct: isStmtRight,
        is_correct: isStmtRight
      };
    });

    // Chuẩn thang điểm Bộ GD&ĐT 2025 cho câu Đúng/Sai 4 ý: 1 ý = 10%, 2 ý = 25%, 3 ý = 50%, 4 ý = 100%
    let ratio = 0;
    if (answeredAny) {
      if (totalStmts === 4) {
        const scale4 = { 0: 0, 1: 0.1, 2: 0.25, 3: 0.5, 4: 1.0 };
        ratio = scale4[matchedCount] ?? 0;
      } else {
        ratio = matchedCount / totalStmts;
      }
    }

    const isAllCorrect = totalStmts > 0 && matchedCount === totalStmts;
    return {
      isCorrect: isAllCorrect,
      pointsRatio: ratio,
      pointsEarned: Number((pts * ratio).toFixed(4)),
      selectedOptionId: null,
      answerText: answeredAny ? JSON.stringify(normalizedStore) : null,
      tfBreakdown,
      matchedCount,
      totalStmts
    };
  }

  // Default: single_choice / multiple_choice
  const correctOpt = (options || []).find((o) => o.is_correct);
  const correctOptId = correctOpt ? Number(correctOpt.id) : null;
  const selectedOptId =
    answerPayload?.selected_option_id !== undefined && answerPayload?.selected_option_id !== null
      ? Number(answerPayload.selected_option_id)
      : null;
  const isCorrect = Boolean(selectedOptId && correctOptId && selectedOptId === correctOptId);

  return {
    isCorrect,
    pointsRatio: isCorrect ? 1 : 0,
    pointsEarned: isCorrect ? pts : 0,
    selectedOptionId: selectedOptId,
    answerText: null,
    tfBreakdown: null
  };
}

module.exports = {
  isShortAnswerCorrect,
  parseTrueFalseChoices,
  gradeQuestionItem
};
