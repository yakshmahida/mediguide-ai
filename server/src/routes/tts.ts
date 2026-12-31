import { Router, Request, Response } from 'express';
import { synthesizeSpeech, NEURAL_VOICE_MAP } from '../services/ttsService';

const router = Router();

// GET /api/tts/voices - List all supported neural voices by language
router.get('/voices', (_req: Request, res: Response) => {
  const voices = Object.entries(NEURAL_VOICE_MAP).map(([lang, info]) => ({
    language: lang,
    locale: info.locale,
    displayName: info.displayName,
    azureVoice: info.azureVoice,
    googleVoice: info.googleVoice
  }));

  res.json({
    success: true,
    activeProvider: process.env.AZURE_SPEECH_KEY
      ? 'azure-neural'
      : process.env.GOOGLE_TTS_API_KEY
      ? 'google-neural2'
      : 'neural-stream',
    totalVoices: voices.length,
    voices
  });
});

// GET /api/tts/speak - Streams high-fidelity natural neural Text-to-Speech audio
router.get('/speak', async (req: Request, res: Response) => {
  const text = req.query.text as string;
  const lang = (req.query.lang as string) || 'en';

  if (!text || typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'Text query parameter must be a valid non-empty string' });
  }

  if (text.length > 3000) {
    return res.status(400).json({ error: 'Text length exceeds maximum allowed limit of 3000 characters' });
  }

  try {
    const result = await synthesizeSpeech({
      text: text.slice(0, 3000),
      language: lang
    });

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', result.audioBuffer.length);
    res.setHeader('X-TTS-Provider', result.provider);
    res.setHeader('X-TTS-Voice', result.voiceName);
    res.setHeader('X-TTS-Locale', result.locale);
    res.setHeader('Cache-Control', 'public, max-age=3600');

    return res.end(result.audioBuffer);
  } catch (err: any) {
    console.warn('TTS speech synthesis unavailable (client fallback active):', err?.message || err);
    if (!res.headersSent) {
      return res.status(503).json({
        error: 'Natural voice synthesis is temporarily unavailable.',
        details: err?.message || String(err)
      });
    }
  }
});

// POST /api/tts/synthesize - JSON endpoint for natural speech synthesis
router.post('/synthesize', async (req: Request, res: Response) => {
  const { text, language, rate, pitch } = req.body;

  if (!text || typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'Text field must be a valid non-empty string' });
  }

  if (text.length > 5000) {
    return res.status(400).json({ error: 'Text length exceeds maximum allowed limit of 5000 characters' });
  }

  try {
    const result = await synthesizeSpeech({
      text: text.slice(0, 5000),
      language: language || 'en',
      rate,
      pitch
    });

    return res.json({
      success: true,
      provider: result.provider,
      voiceName: result.voiceName,
      locale: result.locale,
      audioBase64: result.audioBuffer.toString('base64'),
      mimeType: 'audio/mpeg'
    });
  } catch (err: any) {
    console.error('POST TTS synthesis error:', err);
    return res.status(500).json({
      error: 'Natural voice synthesis failed.',
      details: err?.message || String(err)
    });
  }
});

export default router;
