import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { processMessage, AgentContext } from '../agent/mockAI';
import { translateMedicalText } from '../services/translationService';
import { generateLiveAIReply } from '../services/aiProvider';
import { optionalAuthenticateUser } from '../middleware/auth';

const router = Router();

// In-memory session store (for demo)
const sessions: Map<string, AgentContext> = new Map();

// POST /api/agent/chat - Multilingual Clinical AI Chat
router.post('/chat', optionalAuthenticateUser, async (req: Request, res: Response) => {
  try {
    const { message, sessionId, accessibilityMode = 'standard', language = 'en' } = req.body;

    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Message is required' });
    }

    // Get or create session
    let session = sessionId ? sessions.get(sessionId) : null;
    const sid = sessionId || uuidv4();

    if (!session) {
      session = {
        sessionId: sid,
        conversationHistory: [],
        accessibilityMode,
        journeySteps: []
      };
      sessions.set(sid, session);
    }

    if (req.user) {
      session.user = req.user;
    }

    // Update accessibility mode if changed
    session.accessibilityMode = accessibilityMode;

    // Add user message to history
    session.conversationHistory.push({
      role: 'user',
      content: message,
      timestamp: new Date().toISOString()
    });

    // If query is in a non-English language, translate to English for semantic understanding
    let englishQuery = message;
    if (language && language !== 'en') {
      try {
        const queryTranslation = await translateMedicalText(message, language, 'en');
        if (queryTranslation && queryTranslation.translatedText) {
          englishQuery = queryTranslation.translatedText;
        }
      } catch (e) {
        console.warn('Incoming query translation error, processing directly:', e);
      }
    }

    // Process with AI agent core (handles structured navigation, intents & emergency mode)
    const response = await processMessage(englishQuery, session);

    // If a live AI provider (Gemini / OpenAI) is configured and query is NOT emergency/navigation-plan-only,
    // enhance the natural-language reply with live server-side AI under strict medical safety rules.
    let aiProviderUsed: 'gemini' | 'openai' | 'mock' = 'mock';
    if (!response.emergencyMode && !response.navigationPlan) {
      const liveResult = await generateLiveAIReply(message, language, req.user);
      if (liveResult.usedLiveProvider && liveResult.reply) {
        response.message = liveResult.reply;
        aiProviderUsed = liveResult.provider;
      }
    }

    // If a non-English language was selected, translate the response to patient's language
    let finalMessage = response.message;
    let finalSuggestions = response.suggestions;
    let finalFollowUp = response.followUpQuestion;

    if (language && language !== 'en' && aiProviderUsed === 'mock') {
      try {
        const translation = await translateMedicalText(response.message, 'en', language);
        if (translation && translation.translatedText) {
          finalMessage = translation.translatedText;
        }

        if (response.suggestions && response.suggestions.length > 0) {
          finalSuggestions = await Promise.all(
            response.suggestions.map(async (s) => {
              const st = await translateMedicalText(s, 'en', language);
              return st.translatedText || s;
            })
          );
        }

        if (response.followUpQuestion) {
          const fu = await translateMedicalText(response.followUpQuestion, 'en', language);
          finalFollowUp = fu.translatedText || response.followUpQuestion;
        }
      } catch (err) {
        console.warn('Response translation warning:', err);
      }
    }

    // Add assistant message to history
    session.conversationHistory.push({
      role: 'assistant',
      content: finalMessage,
      timestamp: new Date().toISOString()
    });

    // Store navigation plan if provided
    if (response.navigationPlan) {
      session.navigationPlan = response.navigationPlan;
    }

    return res.json({
      sessionId: sid,
      reply: finalMessage,
      message: finalMessage,
      response: {
        ...response,
        message: finalMessage,
        suggestions: finalSuggestions,
        followUpQuestion: finalFollowUp,
        language
      },
      conversationLength: session.conversationHistory.length
    });
  } catch (error) {
    console.error('Agent error:', error);
    return res.status(500).json({ error: 'Agent processing failed', details: String(error) });
  }
});

// POST /api/agent/translate - Dedicated Real-Time Clinical Translation for Doctor ↔ Patient
router.post('/translate', async (req: Request, res: Response) => {
  try {
    const { text, sourceLanguage = 'hi', targetLanguage = 'en' } = req.body;

    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'Text is required for translation' });
    }

    const result = await translateMedicalText(text, sourceLanguage, targetLanguage);
    return res.json(result);
  } catch (error) {
    console.error('Translation error:', error);
    return res.status(500).json({ error: 'Translation failed', details: String(error) });
  }
});

// GET /api/agent/session/:sessionId - get session state (Protected)
router.get('/session/:sessionId', optionalAuthenticateUser, (req: Request, res: Response) => {
  const session = sessions.get(req.params.sessionId);
  if (!session) {
    return res.status(404).json({ error: 'Session not found' });
  }

  // If session is associated with an authenticated user, only that user or admin can access it
  if (session.user) {
    if (!req.user || (req.user.id !== session.user.id && req.user.role !== 'admin')) {
      return res.status(403).json({ error: 'Access denied: You are not authorized to view this AI conversation.' });
    }
  }

  return res.json({
    sessionId: session.sessionId,
    conversationHistory: session.conversationHistory,
    currentIntent: session.currentIntent,
    navigationPlan: session.navigationPlan,
    accessibilityMode: session.accessibilityMode
  });
});

// DELETE /api/agent/session/:sessionId - clear session (Protected)
router.delete('/session/:sessionId', optionalAuthenticateUser, (req: Request, res: Response) => {
  const session = sessions.get(req.params.sessionId);
  if (session && session.user) {
    if (!req.user || (req.user.id !== session.user.id && req.user.role !== 'admin')) {
      return res.status(403).json({ error: 'Access denied: Unauthorized to terminate session.' });
    }
  }
  sessions.delete(req.params.sessionId);
  return res.json({ success: true });
});

export default router;
