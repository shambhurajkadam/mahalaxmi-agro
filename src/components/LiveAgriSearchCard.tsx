import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  MessageSquare,
  Search,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { GpsLocationState } from '../hooks/useGpsLocation';
import type { AgriSearchResponse } from '../types';
import { apiRequest } from '../utils/api';

interface LiveAgriSearchCardProps {
  gps?: GpsLocationState;
  onConsultTopic?: (topic: string) => void;
}

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#18201B] dark:text-[#F1F5F2]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderFormattedText(answer: string): React.ReactNode {
  const lines = answer.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let bulletBuffer: string[] = [];

  const flushBullets = (keyPrefix: number) => {
    if (bulletBuffer.length === 0) return;
    blocks.push(
      <ul
        key={`ul-${keyPrefix}`}
        className="space-y-1.5 pl-4 list-disc text-sm text-[#354039] dark:text-[#D5DFD8] leading-relaxed"
      >
        {bulletBuffer.map((item, i) => (
          <li key={i}>{renderInlineBold(item)}</li>
        ))}
      </ul>
    );
    bulletBuffer = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushBullets(idx);
      return;
    }

    if (line.startsWith('### ') || line.startsWith('## ') || line.startsWith('# ')) {
      flushBullets(idx);
      const heading = line.replace(/^#{1,3}\s+/, '');
      blocks.push(
        <h4
          key={`h-${idx}`}
          className="text-sm font-bold text-[#18201B] dark:text-[#F1F5F2] pt-2 first:pt-0"
        >
          {renderInlineBold(heading)}
        </h4>
      );
      return;
    }

    if (/^[-*•]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      const cleaned = line.replace(/^([-*•]|\d+\.)\s+/, '');
      bulletBuffer.push(cleaned);
      return;
    }

    flushBullets(idx);
    blocks.push(
      <p key={`p-${idx}`} className="text-sm text-[#354039] dark:text-[#D5DFD8] leading-relaxed">
        {renderInlineBold(line)}
      </p>
    );
  });

  flushBullets(lines.length);
  return <div className="space-y-2.5">{blocks}</div>;
}

export const LiveAgriSearchCard: React.FC<LiveAgriSearchCardProps> = ({
  gps,
  onConsultTopic,
}) => {
  const { language, tr } = useLanguage();
  const [queryInput, setQueryInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<AgriSearchResponse | null>(null);

  const locationLabel = useMemo(() => {
    if (gps?.status === 'active' && gps.place?.shortName) {
      return gps.place.shortName;
    }
    return 'Wathar Phata, Satara, Maharashtra';
  }, [gps?.status, gps?.place?.shortName]);

  const quickTopics = useMemo(
    () => [
      {
        id: 'mandi',
        labelEn: "Today's Mandi Rates",
        labelMr: 'आजचे बाजारभाव',
        queryEn: `Latest APMC mandi market rates for turmeric, soybean, onion, and chickpea in ${locationLabel} and Satara Maharashtra`,
        queryMr: `${locationLabel} आणि सातारा कृषी उत्पन्न बाजार समितीतील हळद, सोयाबीन, कांदा व हरभरा आजचे बाजारभाव`,
      },
      {
        id: 'schemes',
        labelEn: 'Pik Vima & Subsidies',
        labelMr: 'पीक विमा व योजना',
        queryEn:
          'Latest Maharashtra farmer schemes update: Namo Shetkari Samman Nidhi, PM-KISAN installment, Pik Vima crop insurance, and MahaDBT drip subsidy',
        queryMr:
          'महाराष्ट्र शेतकरी योजना ताजी माहिती: नमो शेतकरी सन्मान निधी, पीएम-किसान, पीक विमा व महाडीबीटी ठिबक अनुदान',
      },
      {
        id: 'advisory',
        labelEn: 'University Pest Advisory',
        labelMr: 'कृषी विद्यापीठ सल्ला',
        queryEn: `Latest MPKV Rahuri and ICAR crop pest and disease advisory for Rabi crops and sugarcane in ${locationLabel}`,
        queryMr: `${locationLabel} भागातील रब्बी पिके व उसासाठी महात्मा फुले कृषी विद्यापीठ राहुरी व कृषी विभागाचा ताजा कीड-रोग सल्ला`,
      },
      {
        id: 'frp',
        labelEn: 'Sugarcane FRP & Urea Policy',
        labelMr: 'ऊस एफआरपी व खत माहिती',
        queryEn:
          'Latest Maharashtra sugarcane FRP rate update and central government DAP urea fertilizer subsidy availability news',
        queryMr:
          'महाराष्ट्र ऊस एफआरपी दर ताजी माहिती आणि युरिया व डीएपी खत अनुदान व उपलब्धता अपडेट',
      },
    ],
    [locationLabel]
  );

  const executeSearch = async (searchText: string) => {
    const trimmed = searchText.trim();
    if (trimmed.length < 3) {
      setError(
        tr(
          'Please enter at least 3 characters to search.',
          'शोधण्यासाठी किमान ३ अक्षरे लिहा.'
        )
      );
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await apiRequest<AgriSearchResponse>('/api/agri-search', {
        method: 'POST',
        body: JSON.stringify({
          query: trimmed,
          location: locationLabel,
          language,
        }),
      });
      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr(
              'Unable to reach live web search right now.',
              'सध्या थेट वेब शोध उपलब्ध होऊ शकला नाही.'
            )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeSearch(queryInput);
  };

  const formatFetchedTime = (iso: string) => {
    try {
      return new Date(iso).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  return (
    <section
      aria-label={tr('Live Agri Web Search', 'थेट कृषी वेब शोध')}
      className="rounded-xl border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16] overflow-hidden"
    >
      {/* Header */}
      <div className="bg-[#FBFBF9] dark:bg-[#18221C] border-b border-[#E4E6E0] dark:border-[#243329] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                <Globe className="w-4 h-4 shrink-0" />
                {tr('Google Search Grounded Intel', 'गुगल सर्च आधारित थेट माहिती')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-medium text-[#18201B] dark:text-[#F1F5F2]">
                <MapPin className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80] shrink-0" />
                {locationLabel}
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {tr(
                'Live Mandi Rates, Govt Schemes & Crop Advisories',
                'थेट बाजारभाव, सरकारी योजना व कृषी विद्यापीठ सल्ला'
              )}
            </h2>
            <p className="text-xs sm:text-sm text-[#525E55] dark:text-[#A5B5AA]">
              {tr(
                'Check real-time web updates with verified external links before selling produce or applying subsidies.',
                'शेतमाल विक्रीपूर्वी किंवा अनुदान अर्जापूर्वी ताजी वेब माहिती व अधिकृत दुवे येथे पहा.'
              )}
            </p>
          </div>
        </div>

        {/* Search Input + Quick Topics */}
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#707D73] dark:text-[#8E9F94] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder={tr(
                'Ask about today’s mandi rates, Pik Vima status, or a spray advisory...',
                'आजचे बाजारभाव, पीक विमा अपडेट किंवा कृषी सल्ला शोधा...'
              )}
              className="w-full min-h-[44px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] pl-10 pr-4 text-sm text-[#18201B] dark:text-[#F1F5F2] placeholder-[#707D73] focus:outline-none focus:border-[#1B5E3A]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#154A2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Search className="w-4 h-4" />
            )}
            <span>
              {loading
                ? tr('Searching Web...', 'शोधत आहे...')
                : tr('Search Live Web', 'थेट वेबवर शोधा')}
            </span>
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#525E55] dark:text-[#A5B5AA]">
            {tr('Quick Lookup:', 'झटपट विषय:')}
          </span>
          {quickTopics.map((topic) => (
            <button
              key={topic.id}
              type="button"
              disabled={loading}
              onClick={() => {
                const q = language === 'mr' ? topic.queryMr : topic.queryEn;
                setQueryInput(q);
                executeSearch(q);
              }}
              className="min-h-[34px] px-3 py-1 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] hover:border-[#1B5E3A] hover:text-[#1B5E3A] dark:hover:text-[#4ADE80] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {language === 'mr' ? topic.labelMr : topic.labelEn}
            </button>
          ))}
        </div>
      </div>

      {/* Results Body */}
      <div className="p-5 sm:p-6">
        {loading ? (
          <div className="space-y-3 py-2" aria-live="polite">
            <div className="h-4 w-48 rounded bg-[#EEF2ED] dark:bg-[#1D2721] animate-pulse" />
            <div className="h-3.5 w-full rounded bg-[#EEF2ED] dark:bg-[#1D2721] animate-pulse" />
            <div className="h-3.5 w-11/12 rounded bg-[#EEF2ED] dark:bg-[#1D2721] animate-pulse" />
            <div className="h-3.5 w-3/4 rounded bg-[#EEF2ED] dark:bg-[#1D2721] animate-pulse" />
          </div>
        ) : error ? (
          <div className="rounded-lg border border-[#EADBC8] dark:border-[#5C3D1E] bg-[#FDF8F3] dark:bg-[#231B12] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs sm:text-sm text-[#92400E] dark:text-[#FBBF24]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            {queryInput.trim().length >= 3 && (
              <button
                type="button"
                onClick={() => executeSearch(queryInput)}
                className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-[#92400E] text-xs font-semibold text-[#92400E] dark:text-[#FBBF24] hover:bg-[#92400E]/10 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {tr('Retry', 'पुन्हा प्रयत्न करा')}
              </button>
            )}
          </div>
        ) : result ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E4E6E0] dark:border-[#243329] text-xs text-[#525E55] dark:text-[#A5B5AA]">
              <span>
                {tr('Live Google Search Result for:', 'थेट गुगल शोध निकाल:')}{' '}
                <strong className="text-[#18201B] dark:text-[#F1F5F2]">
                  {result.query}
                </strong>
              </span>
              <span className="font-mono tabular-nums">
                {tr('Updated', 'वेळ')} {formatFetchedTime(result.fetchedAt)}
              </span>
            </div>

            {renderFormattedText(result.answer)}

            {/* Grounded Web Source Citations */}
            {result.sources.length > 0 && (
              <div className="pt-4 border-t border-[#E4E6E0] dark:border-[#243329] space-y-2.5">
                <p className="text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                  {tr('Verified Web Sources (Google Search)', 'अधिकृत वेब संदर्भ (गुगल सर्च)')}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {result.sources.map((src, idx) => (
                    <a
                      key={`${src.uri}-${idx}`}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] px-3 py-2 text-xs text-[#1B5E3A] dark:text-[#4ADE80] hover:border-[#1B5E3A] transition-colors"
                    >
                      <span className="truncate font-medium">{src.title}</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
              {result.searchQueries.length > 0 ? (
                <span className="truncate max-w-2xl">
                  {tr('Web queries:', 'शोध शब्द:')} {result.searchQueries.join(' · ')}
                </span>
              ) : (
                <span />
              )}
              {onConsultTopic && (
                <button
                  type="button"
                  onClick={() =>
                    onConsultTopic(
                      `Follow-up on Google Search update (${result.location}): "${result.query}"`
                    )
                  }
                  className="inline-flex items-center gap-1.5 font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{tr('Discuss with Kendra Agronomist', 'केंद्रातील तज्ज्ञांशी चर्चा करा')}</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="text-xs sm:text-sm text-[#525E55] dark:text-[#A5B5AA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>
              {tr(
                'Select a quick topic above or enter any crop rate, scheme, or advisory query to fetch live Google Search results.',
                'ताज्या बाजारभाव, योजना किंवा कृषी विद्यापीठ सल्ल्यासाठी वरील झटपट विषय निवडा किंवा तुमचा प्रश्न शोधा.'
              )}
            </span>
          </div>
        )}
      </div>
    </section>
  );
};
