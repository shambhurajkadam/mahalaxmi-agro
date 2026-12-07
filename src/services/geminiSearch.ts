import { GoogleGenAI } from '@google/genai';

export interface GroundedSource {
  title: string;
  uri: string;
}

export interface GroundedAgriSearchResult {
  query: string;
  location: string;
  language: 'en' | 'mr';
  answer: string;
  sources: GroundedSource[];
  searchQueries: string[];
  fetchedAt: string;
}

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey = '';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) {
    const err = new Error(
      'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.'
    ) as Error & { statusCode?: number };
    err.statusCode = 503;
    throw err;
  }

  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedApiKey = apiKey;
  }

  return cachedClient;
}

function normalizeGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('api key not valid') ||
    lower.includes('403')
  ) {
    return {
      status: 403,
      message:
        'Gemini API key was rejected. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }

  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'Gemini API quota reached temporarily. Please try again shortly or verify quota in Settings > Secrets.',
    };
  }

  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: 'Requested Gemini model is unavailable right now.',
    };
  }

  const statusCode =
    typeof (err as { statusCode?: unknown })?.statusCode === 'number'
      ? (err as { statusCode: number }).statusCode
      : 500;

  return {
    status: statusCode,
    message: rawMessage || 'Unable to fetch live Google Search data right now.',
  };
}

export async function runGroundedAgriSearch(params: {
  query: string;
  location?: string;
  language?: 'en' | 'mr';
}): Promise<GroundedAgriSearchResult> {
  const query = params.query.trim();
  const location = (params.location || 'Wathar Phata, Satara, Maharashtra, India').trim();
  const language: 'en' | 'mr' = params.language === 'mr' ? 'mr' : 'en';

  const ai = getGeminiClient();
  const todayIso = new Date().toISOString().slice(0, 10);

  const systemInstruction =
    language === 'mr'
      ? [
          'तुम्ही महालक्ष्मी ॲग्रो सर्व्हिसेस (वाठार फाटा, सातारा, महाराष्ट्र) साठी मदत करणारे अचूक कृषी माहिती सहाय्यक आहात.',
          'दिलेल्या प्रश्नाचे उत्तर देण्यासाठी फक्त Google Search द्वारे मिळालेल्या ताज्या आणि अधिकृत माहितीचा वापर करा.',
          'बाजारभाव (APMC/मंडी), सरकारी योजना (PM-KISAN, नमो शेतकरी, पीक विमा, MahaDBT), किंवा कृषी विद्यापीठ (MPKV राहुरी / ICAR) सल्ल्यांबद्दल स्पष्ट, मुद्देसूद मराठीत (१४०–२२० शब्दांत) माहिती द्या.',
          'जे आकडे किंवा तारखा वेब शोधामध्ये आढळत नाहीत ते अंदाजाने देऊ नका.',
        ].join(' ')
      : [
          'You are an accurate agricultural intelligence advisor for Mahalaxmi Agro Services (Wathar Phata, Satara, Maharashtra, India).',
          'Use Google Search to retrieve up-to-date, verified agricultural facts (APMC mandi prices, Maharashtra/India farmer schemes like PM-KISAN, Namo Shetkari, Pik Vima, MahaDBT, and ICAR / MPKV Rahuri crop or pest advisories).',
          'Keep your answer concise (140–220 words), organized with clean plain headings or short bullet points, including units (₹/quintal, dates, or dosage guidelines) found in search results.',
          'Do not invent prices, dates, or subsidies not present in the search findings.',
        ].join(' ');

  const prompt = [
    `Date: ${todayIso}`,
    `Farmer Region / Location: ${location}`,
    `Response Language: ${language === 'mr' ? 'Marathi (मराठी)' : 'English'}`,
    `Farmer Query: ${query}`,
  ].join('\n');

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
        tools: [{ googleSearch: {} }],
      },
    });

    const answer = (response.text ?? '').trim();
    const metadata = response.candidates?.[0]?.groundingMetadata;
    const rawChunks = Array.isArray(metadata?.groundingChunks)
      ? metadata.groundingChunks
      : [];

    const seenUrls = new Set<string>();
    const sources: GroundedSource[] = [];
    for (const chunk of rawChunks) {
      const uri = chunk.web?.uri?.trim();
      if (!uri || seenUrls.has(uri)) continue;
      seenUrls.add(uri);
      let fallbackTitle = uri;
      try {
        fallbackTitle = new URL(uri).hostname.replace(/^www\./, '');
      } catch {
        // Keep raw URI fallback
      }
      sources.push({
        title: chunk.web?.title?.trim() || fallbackTitle,
        uri,
      });
    }

    const searchQueries = Array.isArray(metadata?.webSearchQueries)
      ? metadata.webSearchQueries
          .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
          .slice(0, 5)
      : [];

    if (!answer) {
      throw new Error('No response content was returned from Google Search grounding.');
    }

    return {
      query,
      location,
      language,
      answer,
      sources,
      searchQueries,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    const normalized = normalizeGeminiError(err);
    const wrapped = new Error(normalized.message) as Error & { statusCode?: number };
    wrapped.statusCode = normalized.status;
    throw wrapped;
  }
}
