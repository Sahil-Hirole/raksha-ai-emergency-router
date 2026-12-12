import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { validateReportText } from './hospitalRouter.ts';
import type { LanguageCode, TriageRecord, TriageSeverity } from './types.ts';

const LANGUAGE_NAMES: Record<LanguageCode, string> = {
  en: 'English',
  hi: 'Hindi (Devanagari script)',
  kn: 'Kannada (Kannada script)',
  te: 'Telugu (Telugu script)',
};

export function normalizeLanguage(val: unknown): LanguageCode {
  if (val === 'hi' || val === 'kn' || val === 'te') return val;
  return 'en';
}

function normalizeSeverity(val: unknown): TriageSeverity {
  const lower = String(val ?? '').toLowerCase();
  if (lower === 'critical') return 'critical';
  if (lower === 'moderate') return 'moderate';
  return 'serious';
}

function extractJson(raw: string): Record<string, unknown> {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('AI returned unreadable JSON response.');
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('503 Request timed out')), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export interface TriageRequestBody {
  text?: unknown;
  language?: unknown;
  patient_name?: unknown;
  age?: unknown;
}

export async function runEmergencyTriage(
  body: TriageRequestBody,
): Promise<{ status: number; payload: { triage: TriageRecord } | { error: string } }> {
  const rawText = typeof body?.text === 'string' ? body.text : '';
  const language = normalizeLanguage(body?.language);
  const patientName =
    typeof body?.patient_name === 'string' ? body.patient_name.trim() : '';
  const age = typeof body?.age === 'string' ? body.age.trim() : '';

  const validation = validateReportText(rawText);
  if (!validation.valid) {
    return {
      status: 400,
      payload: { error: validation.reason ?? 'Invalid emergency report.' },
    };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      status: 503,
      payload: {
        error:
          'GEMINI_API_KEY is not configured. Add it in your environment variables / Secrets panel to run AI triage.',
      },
    };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const targetLanguageName = LANGUAGE_NAMES[language];
  const prompt =
    `Selected user language: ${targetLanguageName}\n` +
    `Patient name (if provided): ${patientName || 'Not provided'}\n` +
    `Patient age (if provided): ${age || 'Not provided'}\n` +
    `Emergency report: "${rawText.trim()}"`;

  const triageConfig = {
    systemInstruction:
      'You are RakshaAI, an emergency medical triage assistant. ' +
      'Return ONLY valid JSON matching the exact schema. ' +
      'Always use cautious wording ("possible", "suggested") and NEVER claim a confirmed medical diagnosis. ' +
      'Classify severity strictly as "critical", "serious", or "moderate". ' +
      `Write "symptoms", "likely_category", and "recommended_action" in ${targetLanguageName} so the caller can read it easily. ` +
      'Always write "english_summary", "required_specialty", and "suggested_equipment" in clear clinical English for the hospital ER dashboard.',
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        patient_name: {
          type: Type.STRING,
          description: 'Patient name if provided, else "Unknown Patient".',
        },
        age: {
          type: Type.STRING,
          description: 'Patient age if provided or mentioned in text, else "Not specified".',
        },
        symptoms: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: `2 to 4 extracted symptoms written in ${targetLanguageName}.`,
        },
        severity: {
          type: Type.STRING,
          description: 'Must be exactly one of: "critical", "serious", "moderate".',
        },
        likely_category: {
          type: Type.STRING,
          description: `Cautious category label in ${targetLanguageName} (e.g. "possible cardiac emergency").`,
        },
        required_specialty: {
          type: Type.STRING,
          description:
            'Primary hospital specialty in English (e.g. "Cardiac", "Trauma", "Burns", "Neurology", "Pediatrics", "Emergency").',
        },
        suggested_equipment: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description:
            '2 to 4 suggested clinical resources in English (e.g. "ECG", "Cardiac ICU", "Oxygen").',
        },
        recommended_action: {
          type: Type.STRING,
          description: `Short cautious next-step recommendation in ${targetLanguageName}.`,
        },
        english_summary: {
          type: Type.STRING,
          description:
            'Concise clinical summary in English for the receiving hospital team, using cautious phrasing.',
        },
      },
      required: [
        'patient_name',
        'age',
        'symptoms',
        'severity',
        'likely_category',
        'required_specialty',
        'suggested_equipment',
        'recommended_action',
        'english_summary',
      ],
    },
  };

  const attempts: Array<{ model: string; useThinking: boolean; timeoutMs: number }> = [
    { model: 'gemini-4-hydrogen', useThinking: true, timeoutMs: 10000 },
    { model: 'gemini-3.5-flash-lite', useThinking: false, timeoutMs: 10000 },
    { model: 'gemini-4-hydrogen', useThinking: false, timeoutMs: 12000 },
  ];

  let lastError: unknown;
  for (const attempt of attempts) {
    try {
      const result = await withTimeout(
        ai.models.generateContent({
          model: attempt.model,
          contents: [prompt],
          config: attempt.useThinking
            ? { ...triageConfig, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : triageConfig,
        }),
        attempt.timeoutMs,
      );

      const parsed = extractJson(result.text ?? '{}');
      const triage: TriageRecord = {
        id: `CASE-${Date.now().toString(36).toUpperCase()}`,
        patient_name:
          patientName || String(parsed.patient_name ?? 'Unknown Patient').trim(),
        age: age || String(parsed.age ?? 'Not specified').trim(),
        symptoms: Array.isArray(parsed.symptoms)
          ? parsed.symptoms.slice(0, 5).map(String)
          : ['Symptom reported'],
        severity: normalizeSeverity(parsed.severity),
        likely_category: String(
          parsed.likely_category ?? 'possible acute emergency',
        ).trim(),
        required_specialty: String(
          parsed.required_specialty ?? 'Emergency',
        ).trim(),
        suggested_equipment: Array.isArray(parsed.suggested_equipment)
          ? parsed.suggested_equipment.slice(0, 5).map(String)
          : ['Emergency Triage Bay', 'Vital Signs Monitor'],
        recommended_action: String(
          parsed.recommended_action ??
            'Proceed promptly to the nearest equipped emergency hospital or call 112.',
        ).trim(),
        english_summary: String(
          parsed.english_summary ??
            'Possible acute medical emergency requiring prompt emergency evaluation.',
        ).trim(),
        language,
        raw_report: rawText.trim(),
        created_at: new Date().toISOString(),
      };

      return { status: 200, payload: { triage } };
    } catch (err) {
      lastError = err;
      console.warn(
        `Triage attempt failed (${attempt.model}):`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  const rawMsg =
    lastError instanceof Error ? lastError.message : 'Unable to reach AI triage service.';
  let friendly = rawMsg;
  try {
    const parsedErr = JSON.parse(rawMsg);
    if (parsedErr?.error?.message) {
      friendly = String(parsedErr.error.message);
    }
  } catch {
    // keep rawMsg
  }

  return {
    status: 502,
    payload: {
      error: `AI triage could not complete (${friendly}). Tap Retry to try again.`,
    },
  };
}
