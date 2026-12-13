import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { validateReportText } from './hospitalRouter.ts';
import { buildOfflineFallbackTriage } from './offlineTriage.ts';
import type {
  LanguageCode,
  TriageErrorCategory,
  TriageRecord,
  TriageSeverity,
} from './types.ts';

export type { TriageErrorCategory };

export const DEFAULT_PRIMARY_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_FALLBACK_MODEL = 'gemini-4-hydrogen';

const LANGUAGE_NAMES: Record<LanguageCode, string> = {
  en: 'English',
  hi: 'Hindi (Devanagari script)',
  kn: 'Kannada (Kannada script)',
  te: 'Telugu (Telugu script)',
};

export interface TriageEnvironmentInfo {
  keyPresent: boolean;
  modelPrimary: string;
  modelFallback: string;
  nodeEnv: string;
}

export function getTriageEnvironmentInfo(): TriageEnvironmentInfo {
  return {
    keyPresent: Boolean(process.env.GEMINI_API_KEY?.trim()),
    modelPrimary: process.env.GEMINI_MODEL_PRIMARY?.trim() || DEFAULT_PRIMARY_MODEL,
    modelFallback: process.env.GEMINI_MODEL_FALLBACK?.trim() || DEFAULT_FALLBACK_MODEL,
    nodeEnv: process.env.NODE_ENV?.trim() || 'development',
  };
}

export function getConfiguredTriageModels(): string[] {
  const { modelPrimary, modelFallback } = getTriageEnvironmentInfo();
  return Array.from(new Set([modelPrimary, modelFallback]));
}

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

function sanitizeText(raw: string): string {
  let clean = raw;
  const key = process.env.GEMINI_API_KEY?.trim();
  if (key && key.length >= 6) {
    clean = clean.split(key).join('[REDACTED]');
  }
  return clean.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED]');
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

export const TRIAGE_TIMEOUT_MS = 15000;

function supportsThinkingLevelLow(model: string): boolean {
  return /^(gemini-3|gemini-4)/i.test(model) && !/flash-lite/i.test(model);
}

function raceWithAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(
      signal.reason instanceof Error
        ? signal.reason
        : new Error('AI triage request timed out after 15 seconds.'),
    );
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(
        signal.reason instanceof Error
          ? signal.reason
          : new Error('AI triage request timed out after 15 seconds.'),
      );
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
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

const modelCooldownUntil = new Map<string, number>();

export interface FormattedTriageError {
  category: Exclude<TriageErrorCategory, 'missing_key'>;
  httpStatus: number;
  message: string;
  isQuotaError: boolean;
  isAuthError: boolean;
  isModelError: boolean;
  retryAfterSeconds?: number;
}

export function formatGeminiTriageError(
  err: unknown,
  modelAttempted?: string,
): FormattedTriageError {
  const errObj =
    typeof err === 'object' && err !== null
      ? (err as { status?: unknown; name?: unknown; code?: unknown })
      : null;
  const rawMsg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : 'Unable to reach AI triage service.';

  let code: number | undefined = typeof errObj?.status === 'number' ? errObj.status : undefined;
  let statusText = '';
  let apiMessage = rawMsg;
  let retryAfterSeconds: number | undefined;

  const jsonStart = rawMsg.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(rawMsg.slice(jsonStart)) as {
        error?: {
          code?: number;
          status?: string;
          message?: string;
          details?: Array<{ retryDelay?: string }>;
        };
      };
      if (parsed?.error) {
        if (typeof parsed.error.code === 'number') code = parsed.error.code;
        statusText = String(parsed.error.status ?? '');
        if (parsed.error.message) apiMessage = String(parsed.error.message);
        const retryEntry = parsed.error.details?.find(
          (d) => typeof d?.retryDelay === 'string',
        );
        if (retryEntry?.retryDelay) {
          const match = retryEntry.retryDelay.match(/(\d+)/);
          if (match) retryAfterSeconds = Number(match[1]);
        }
      }
    } catch {
      // keep rawMsg
    }
  }

  const safeApiMessage = sanitizeText(apiMessage);
  const errCodeStr = typeof errObj?.code === 'string' ? errObj.code : '';
  const lower = `${rawMsg} ${apiMessage} ${statusText} ${errCodeStr}`.toLowerCase();

  // Invalid / unauthorized key (never reports missing_key here; missing_key is only when env var is truly absent)
  if (
    code === 401 ||
    code === 403 ||
    (code === 400 && lower.includes('api_key_invalid')) ||
    lower.includes('unauthenticated') ||
    lower.includes('permission_denied') ||
    lower.includes('api key not valid') ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key')
  ) {
    return {
      category: 'invalid_key',
      httpStatus: code === 401 ? 401 : 403,
      message:
        'Gemini API key was rejected (401/403). Verify GEMINI_API_KEY in server configuration.',
      isQuotaError: false,
      isAuthError: true,
      isModelError: false,
    };
  }

  // Model not found or retired/unsupported
  if (
    code === 404 ||
    lower.includes('not_found') ||
    lower.includes('not found') ||
    lower.includes('no longer available') ||
    lower.includes('is not supported') ||
    lower.includes('unsupported model')
  ) {
    return {
      category: 'model_not_found',
      httpStatus: 404,
      message: modelAttempted
        ? `Gemini model "${modelAttempted}" was not found or is unavailable for this API key.`
        : `Requested Gemini model was not found or is unavailable (${safeApiMessage}).`,
      isQuotaError: false,
      isAuthError: false,
      isModelError: true,
    };
  }

  // Rate / quota exhausted
  if (
    code === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota exceeded') ||
    lower.includes('rate limit')
  ) {
    return {
      category: 'quota',
      httpStatus: 429,
      message:
        'Gemini API rate or quota limit reached (429). Wait briefly and tap Retry Analysis.',
      isQuotaError: true,
      isAuthError: false,
      isModelError: false,
      retryAfterSeconds,
    };
  }

  // Request timeout
  if (
    errObj?.name === 'AbortError' ||
    code === 504 ||
    errCodeStr === 'ETIMEDOUT' ||
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('aborted')
  ) {
    return {
      category: 'timeout',
      httpStatus: 504,
      message: 'AI triage request timed out after 15 seconds. Tap Retry Analysis to try again.',
      isQuotaError: false,
      isAuthError: false,
      isModelError: false,
    };
  }

  // Network / connectivity / upstream failure
  return {
    category: 'network',
    httpStatus: 502,
    message: `Network or upstream error contacting Gemini AI (${safeApiMessage}). Tap Retry Analysis to try again.`,
    isQuotaError: false,
    isAuthError: false,
    isModelError: false,
  };
}

export interface GeminiClientLike {
  models: {
    generateContent: (params: {
      model: string;
      contents: string[];
      config: Record<string, unknown>;
    }) => Promise<{ text?: string }>;
    list?: (params?: { config?: { pageSize?: number } }) => Promise<AsyncIterable<{ name?: string }>>;
  };
}

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function stripModelsPrefix(name: string): string {
  return name.replace(/^models\//i, '').trim();
}

export interface ModelsCheckResponse {
  keyPresent: boolean;
  modelPrimary?: string;
  modelFallback?: string;
  primaryAvailable?: boolean;
  fallbackAvailable?: boolean;
  availableCount?: number;
  models?: string[];
  errorCategory?: Exclude<TriageErrorCategory, 'missing_key'>;
  error?: string;
}

export async function checkAvailableGeminiModels(deps?: {
  client?: GeminiClientLike;
}): Promise<{ status: number; payload: ModelsCheckResponse }> {
  const { keyPresent, modelPrimary, modelFallback } = getTriageEnvironmentInfo();
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!keyPresent || !apiKey) {
    console.warn('[RakshaAI Models Check]', { category: 'missing_key', model: 'none' });
    return {
      status: 200,
      payload: { keyPresent: false },
    };
  }

  const ai = deps?.client ?? createGeminiClient(apiKey);
  if (!ai.models.list) {
    return {
      status: 500,
      payload: {
        keyPresent: true,
        modelPrimary,
        modelFallback,
        primaryAvailable: false,
        fallbackAvailable: false,
        errorCategory: 'network',
        error: 'Model listing is unavailable in the configured SDK client.',
      },
    };
  }

  try {
    const pager = await ai.models.list({ config: { pageSize: 100 } });
    const models: string[] = [];
    for await (const item of pager) {
      if (item?.name) {
        models.push(stripModelsPrefix(item.name));
      }
    }

    const availableSet = new Set(models.map((m) => m.toLowerCase()));
    const primaryAvailable = availableSet.has(stripModelsPrefix(modelPrimary).toLowerCase());
    const fallbackAvailable = availableSet.has(stripModelsPrefix(modelFallback).toLowerCase());

    return {
      status: 200,
      payload: {
        keyPresent: true,
        modelPrimary,
        modelFallback,
        primaryAvailable,
        fallbackAvailable,
        availableCount: models.length,
        models,
      },
    };
  } catch (err) {
    const formatted = formatGeminiTriageError(err);
    console.error('[RakshaAI Models Check] failed', {
      category: formatted.category,
      model: modelPrimary,
    });
    return {
      status: formatted.httpStatus,
      payload: {
        keyPresent: true,
        modelPrimary,
        modelFallback,
        primaryAvailable: false,
        fallbackAvailable: false,
        errorCategory: formatted.category,
        error: formatted.message,
      },
    };
  }
}

export async function runEmergencyTriage(
  body: TriageRequestBody,
  deps?: { client?: GeminiClientLike },
): Promise<{
  status: number;
  payload:
    | {
        triage: TriageRecord;
        warning?: string;
        errorCategory?: TriageErrorCategory;
        attemptedModels?: string[];
      }
    | { error: string };
}> {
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

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey && !deps?.client) {
    console.warn('[RakshaAI Triage] failed', {
      category: 'missing_key',
      model: 'none',
    });
    const fallbackTriage = buildOfflineFallbackTriage({
      text: rawText,
      language,
      patientName,
      age,
    });
    return {
      status: 200,
      payload: {
        triage: fallbackTriage,
        errorCategory: 'missing_key',
        warning:
          'GEMINI_API_KEY is missing on the server. Offline Rule-Based Triage was used instead.',
      },
    };
  }

  const ai = deps?.client ?? createGeminiClient(apiKey as string);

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

  const configuredModels = getConfiguredTriageModels();
  const now = Date.now();
  const activeModels = configuredModels.filter((m) => (modelCooldownUntil.get(m) ?? 0) <= now);
  const modelsToTry = activeModels.length > 0 ? activeModels : configuredModels;

  const controller = new AbortController();
  const timeoutTimer = setTimeout(() => {
    controller.abort(new Error('AI triage request timed out after 15 seconds.'));
  }, TRIAGE_TIMEOUT_MS);

  let lastError: unknown;
  let lastModelAttempted: string | undefined;
  const attemptedModels: string[] = [];

  try {
    for (const model of modelsToTry) {
      if (controller.signal.aborted) break;
      lastModelAttempted = model;
      attemptedModels.push(model);

      try {
        const result = await raceWithAbort(
          ai.models.generateContent({
            model,
            contents: [prompt],
            config: {
              ...triageConfig,
              abortSignal: controller.signal,
              ...(supportsThinkingLevelLow(model)
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
            },
          }),
          controller.signal,
        );

        modelCooldownUntil.delete(model);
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
          is_offline_fallback: false,
        };

        return { status: 200, payload: { triage } };
      } catch (err) {
        lastError = err;
        const formatted = formatGeminiTriageError(err, model);
        console.error('[RakshaAI Triage] attempt failed', {
          category: formatted.category,
          model,
        });

        if (formatted.isQuotaError) {
          const cooldownMs = Math.min(
            Math.max((formatted.retryAfterSeconds ?? 60) * 1000, 30000),
            300000,
          );
          modelCooldownUntil.set(model, Date.now() + cooldownMs);
        }
        if (formatted.isAuthError || controller.signal.aborted) {
          break;
        }
        // For model_not_found, quota, or network, automatically proceed to fallback model
      }
    }
  } finally {
    clearTimeout(timeoutTimer);
  }

  const finalError = formatGeminiTriageError(lastError, lastModelAttempted);
  const fallbackTriage = buildOfflineFallbackTriage({
    text: rawText,
    language,
    patientName,
    age,
  });
  return {
    status: 200,
    payload: {
      triage: fallbackTriage,
      errorCategory: finalError.category,
      warning: finalError.message,
      attemptedModels,
    },
  };
}
