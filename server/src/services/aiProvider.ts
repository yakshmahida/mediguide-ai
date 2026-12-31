import { AuthUser } from '../middleware/auth';

export interface LiveAIResult {
  usedLiveProvider: boolean;
  provider: 'gemini' | 'openai' | 'mock';
  reply?: string;
}

const SYSTEM_SAFETY_PROMPT = `You are NOVA, the AI assistant for NovaCare Multispeciality Hospital (MediGuide AI).

STRICT MEDICAL SAFETY RULES:
1. NEVER diagnose a patient or claim certainty about a medical condition.
2. NEVER prescribe medications, dosages, or change a doctor's prescription.
3. For emergencies (chest pain, difficulty breathing, severe bleeding, stroke symptoms, loss of consciousness), immediately direct the user to call emergency services or proceed to the Ground Floor Trauma & Emergency Department.
4. Clearly distinguish general hospital information from clinician-reviewed medical advice.
5. Never invent patient records, test results, or another patient's private data.
6. Be concise, empathetic, clear, and helpful for navigation, appointments, departments, queues, and platform guidance.`;

export async function generateLiveAIReply(
  message: string,
  language: string,
  user?: AuthUser
): Promise<LiveAIResult> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (!geminiKey && !openaiKey) {
    return { usedLiveProvider: false, provider: 'mock' };
  }

  const userContext = user
    ? `Authenticated user: ${user.name} (role: ${user.role}${user.department ? `, department: ${user.department}` : ''}). Language code: ${language}.`
    : `Unauthenticated visitor. Language code: ${language}.`;

  try {
    if (geminiKey) {
      const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.0-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: `${SYSTEM_SAFETY_PROMPT}\n${userContext}` }] },
          contents: [{ role: 'user', parts: [{ text: message }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 500 },
        }),
        signal: AbortSignal.timeout(12000),
      });

      if (res.ok) {
        const data: any = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text && typeof text === 'string' && text.trim()) {
          return { usedLiveProvider: true, provider: 'gemini', reply: text.trim() };
        }
      }
    }

    if (openaiKey) {
      const model = process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini';
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: `${SYSTEM_SAFETY_PROMPT}\n${userContext}` },
            { role: 'user', content: message },
          ],
          temperature: 0.4,
          max_tokens: 500,
        }),
        signal: AbortSignal.timeout(12000),
      });

      if (res.ok) {
        const data: any = await res.json();
        const text = data?.choices?.[0]?.message?.content;
        if (text && typeof text === 'string' && text.trim()) {
          return { usedLiveProvider: true, provider: 'openai', reply: text.trim() };
        }
      }
    }
  } catch (err) {
    console.warn('Live AI provider request failed, falling back to local safe Mock AI:', err);
  }

  return { usedLiveProvider: false, provider: 'mock' };
}
