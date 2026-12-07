import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileArchive,
  Loader2,
  Monitor,
  RefreshCw,
  Share2,
  Smartphone,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { AppUpdaterState, AutoUpdateMode } from '../hooks/useAppUpdater';
import { useLanguage } from '../contexts/LanguageContext';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export async function triggerAppZipDownload(): Promise<void> {
  const res = await fetch('/api/download-app-zip');
  if (!res.ok) {
    throw new Error('Failed to generate ZIP package.');
  }
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = 'mahalaxmi-agro-services.zip';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
}

const DownloadAppGuideModal: React.FC<{
  onClose: () => void;
  isIOS: boolean;
  isAndroid: boolean;
  isInIframe: boolean;
  isInstallable: boolean;
  onTriggerNativeInstall: () => Promise<boolean>;
}> = ({
  onClose,
  isIOS,
  isAndroid,
  isInIframe,
  isInstallable,
  onTriggerNativeInstall,
}) => {
  const { tr } = useLanguage();
  const [copied, setCopied] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipError, setZipError] = useState('');
  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : '';

  const handleZipDownload = async () => {
    setDownloadingZip(true);
    setZipError('');
    try {
      await triggerAppZipDownload();
    } catch {
      setZipError(tr('Could not download ZIP right now.', 'सध्या ZIP डाउनलोड होऊ शकले नाही.'));
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleCopyUrl = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr('Download Mahalaxmi Agro App', 'महालक्ष्मी ॲग्रो ॲप डाउनलोड करा')}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    >
      <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#131B16] p-6 border border-[#E4E6E0] dark:border-[#243329] shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/icon.svg"
              alt="Mahalaxmi Agro Services"
              className="w-11 h-11 rounded-xl border border-[#E4E6E0] dark:border-[#243329] shrink-0"
            />
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#18201B] dark:text-[#F1F5F2]">
                {tr('Download Mahalaxmi Agro App', 'महालक्ष्मी ॲग्रो ॲप डाउनलोड करा')}
              </h3>
              <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                {tr(
                  'Install directly on Phone or Computer — works offline',
                  'मोबाइल किंवा संगणकावर थेट इन्स्टॉल करा — ऑफलाइनही चालते'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2] cursor-pointer"
            aria-label={tr('Close download guide', 'माहिती बंद करा')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isInstallable && (
          <button
            type="button"
            onClick={async () => {
              const accepted = await onTriggerNativeInstall();
              if (accepted) onClose();
            }}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#154A2E] transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{tr('Install App Now', 'आता ॲप इन्स्टॉल करा')}</span>
          </button>
        )}

        {isInIframe && !isInstallable && (
          <div className="rounded-lg border border-[#E7C89C] dark:border-[#5C3D1E] bg-[#FDF8F3] dark:bg-[#231B12] p-3.5 text-xs text-[#78350F] dark:text-[#E5D3BD] leading-relaxed">
            {tr(
              'You are viewing inside an embedded preview. Copy the direct app link below and open it in Chrome or Safari to see the one-tap Install prompt.',
              'तुम्ही सध्या प्रीव्ह्यू फ्रेममध्ये पाहत आहात. एक-क्लिक इन्स्टॉलसाठी खालील थेट लिंक कॉपी करून Chrome किंवा Safari मध्ये उघडा.'
            )}
          </div>
        )}

        <div className="space-y-3 text-xs sm:text-sm text-[#354039] dark:text-[#D5DFD8]">
          {isIOS ? (
            <div className="rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] p-4 space-y-2">
              <p className="font-semibold text-[#18201B] dark:text-[#F1F5F2] inline-flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80]" />
                {tr('iPhone / iPad (Safari)', 'आयफोन / आयपॅड (Safari)')}
              </p>
              <ol className="list-decimal pl-5 space-y-1 text-xs text-[#525E55] dark:text-[#A5B5AA]">
                <li>
                  {tr('Tap the ', 'खालील Safari बारमधील ')}
                  <strong className="text-[#18201B] dark:text-[#F1F5F2]">
                    {tr('Share', 'Share')}
                  </strong>
                  {tr(' icon in Safari.', ' चिन्हावर टॅप करा.')}
                </li>
                <li>
                  {tr('Scroll down and choose ', 'खाली स्क्रोल करून ')}
                  <strong className="text-[#18201B] dark:text-[#F1F5F2]">
                    {tr('Add to Home Screen', 'Add to Home Screen')}
                  </strong>
                  {tr('.', ' निवडा.')}
                </li>
              </ol>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] p-3.5 space-y-1.5">
                <p className="font-semibold text-xs text-[#18201B] dark:text-[#F1F5F2] inline-flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80]" />
                  {tr('Android Mobile (Chrome)', 'अँड्रॉइड मोबाइल (Chrome)')}
                </p>
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] leading-relaxed">
                  {isAndroid
                    ? tr(
                        'Tap the browser menu (⋮) in the top right and select "Install app" or "Add to Home screen".',
                        'वरच्या उजव्या कोपऱ्यातील मेनू (⋮) वर टॅप करून "Install app" किंवा "Add to Home screen" निवडा.'
                      )
                    : tr(
                        'Open on Android Chrome, tap menu (⋮), and choose "Install app" / "Add to Home screen".',
                        'अँड्रॉइड Chrome मध्ये उघडून मेनू (⋮) मधून "Install app" / "Add to Home screen" निवडा.'
                      )}
                </p>
              </div>

              {!isAndroid && (
                <div className="rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] p-3.5 space-y-1.5">
                  <p className="font-semibold text-xs text-[#18201B] dark:text-[#F1F5F2] inline-flex items-center gap-1.5">
                    <Monitor className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80]" />
                    {tr('Computer (Chrome / Edge)', 'संगणक / लॅपटॉप (Chrome / Edge)')}
                  </p>
                  <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] leading-relaxed">
                    {tr(
                      'Click the Install App icon on the right side of the browser address bar, or open Menu → Cast, save, and share → Install.',
                      'ब्राउझरच्या अ‍ॅड्रेस बारमधील इन्स्टॉल चिन्हावर क्लिक करा किंवा मेनू → Install निवडा.'
                    )}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Copy App URL */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-[#525E55] dark:text-[#A5B5AA]">
            {tr('Direct App Link', 'ॲपची थेट लिंक')}
          </p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={appUrl}
              aria-label={tr('App download URL', 'ॲप लिंक')}
              className="flex-1 min-h-[38px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-[#FBFBF9] dark:bg-[#18221C] px-3 text-xs font-mono text-[#354039] dark:text-[#D5DFD8] truncate"
            />
            <button
              type="button"
              onClick={handleCopyUrl}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3 text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2] hover:border-[#1B5E3A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#1B5E3A] dark:text-[#4ADE80]" />
                  <span>{tr('Copied', 'कॉपी झाले')}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>{tr('Copy Link', 'कॉपी करा')}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Download Full App Source ZIP */}
        <div className="pt-2 border-t border-[#E4E6E0] dark:border-[#243329] space-y-2">
          <button
            type="button"
            disabled={downloadingZip}
            onClick={handleZipDownload}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#1B5E3A] dark:border-[#4ADE80] bg-white dark:bg-[#131B16] px-4 py-2 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:bg-[#F4F8F4] dark:hover:bg-[#16271D] transition-colors disabled:opacity-60 cursor-pointer"
          >
            {downloadingZip ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileArchive className="w-4 h-4" />
            )}
            <span>
              {downloadingZip
                ? tr('Preparing App ZIP...', 'ZIP फाईल तयार होत आहे...')
                : tr('Download Full App ZIP (.zip)', 'संपूर्ण ॲप ZIP डाउनलोड करा (.zip)')}
            </span>
          </button>
          {zipError && (
            <p className="text-[11px] text-[#B91C1C] dark:text-[#F87171]">{zipError}</p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[40px] rounded-lg bg-[#F3F4F1] dark:bg-[#1E2C23] py-2 text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2] hover:bg-[#E4E6E0] dark:hover:bg-[#26382C] transition-colors cursor-pointer"
        >
          {tr('Done', 'पूर्ण')}
        </button>
      </div>
    </div>
  );
};

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'banner' | 'link' }> = ({
  variant = 'compact',
}) => {
  const { tr } = useLanguage();
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Hide when already launched as an installed standalone app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const buttonClass =
    variant === 'banner'
      ? 'min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#154A2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
      : variant === 'link'
      ? 'inline-flex items-center gap-1.5 text-xs font-medium text-[#1B5E3A] dark:text-[#4ADE80] hover:underline whitespace-nowrap shrink-0 cursor-pointer'
      : 'min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3.5 py-2 text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2] hover:border-[#1B5E3A] hover:bg-[#F4F8F4] dark:hover:bg-[#1E2C23] transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClass}>
        <Download
          className={`w-4 h-4 shrink-0 ${
            variant === 'banner' ? 'text-white' : 'text-[#1B5E3A] dark:text-[#4ADE80]'
          }`}
        />
        <span>{tr('Download App', 'ॲप डाउनलोड करा')}</span>
      </button>

      {showGuide && (
        <DownloadAppGuideModal
          onClose={() => setShowGuide(false)}
          isIOS={isIOS}
          isAndroid={isAndroid}
          isInIframe={isInIframe}
          isInstallable={isInstallable}
          onTriggerNativeInstall={install}
        />
      )}
    </>
  );
};

export const DownloadAppSection: React.FC<{ currentVersion?: string }> = ({
  currentVersion,
}) => {
  const { tr } = useLanguage();
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [zipError, setZipError] = useState('');

  const handleDownloadClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) setShowGuide(true);
      return;
    }
    setShowGuide(true);
  };

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    setZipError('');
    try {
      await triggerAppZipDownload();
    } catch {
      setZipError(tr('ZIP download failed. Please retry.', 'ZIP डाउनलोड अयशस्वी झाले.'));
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <section
      aria-label={tr('Download Mahalaxmi Agro Mobile & Desktop App', 'महालक्ष्मी ॲग्रो ॲप डाउनलोड करा')}
      className="rounded-xl border border-[#D4DCD5] dark:border-[#243329] bg-[#F4F8F4] dark:bg-[#16271D] p-5 sm:p-6"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <img
            src="/icon.svg"
            alt="Mahalaxmi Agro Services App Icon"
            className="w-14 h-14 rounded-xl border border-[#CBD5CD] dark:border-[#2C4737] bg-white shrink-0"
          />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#525E55] dark:text-[#A5B5AA]">
              <span className="font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
                {tr('Android, iOS & Desktop App', 'अँड्रॉइड, आयफोन आणि संगणक ॲप')}
              </span>
              {currentVersion && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">v{currentVersion}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{tr('Works Offline', 'ऑफलाइनही चालते')}</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-[#18201B] dark:text-[#F1F5F2]">
              {tr(
                'Download Mahalaxmi Agro Services App',
                'महालक्ष्मी ॲग्रो सर्व्हिसेस ॲप डाउनलोड करा'
              )}
            </h2>
            <p className="text-xs sm:text-sm text-[#354039] dark:text-[#D5DFD8] max-w-2xl">
              {tr(
                'Save the app directly to your home screen for one-tap access to live store stock, weather spray guidance, fertilizer dosage, and crop alerts even in weak village networks.',
                'थेट दुकान साठा, फवारणी हवामान सल्ला, खत प्रमाण व पीक सूचना एका क्लिकवर पाहण्यासाठी तुमच्या मोबाइल स्क्रीनवर ॲप सेव्ह करा — कमी नेटवर्कमध्येही उपयुक्त.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isInstalled ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B5E3A] dark:text-[#4ADE80]">
              <CheckCircle2 className="w-4 h-4" />
              {tr('Installed on This Device', 'या डिव्हाइसवर इन्स्टॉल आहे')}
            </span>
          ) : (
            <button
              type="button"
              onClick={handleDownloadClick}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#154A2E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{tr('Download App', 'ॲप डाउनलोड करा')}</span>
            </button>
          )}

          <button
            type="button"
            disabled={downloadingZip}
            onClick={handleDownloadZip}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#1B5E3A] dark:border-[#4ADE80] bg-white dark:bg-[#131B16] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#1B5E3A] dark:text-[#4ADE80] hover:bg-[#EEF6F0] dark:hover:bg-[#1E2C23] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {downloadingZip ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <FileArchive className="w-4 h-4 shrink-0" />
            )}
            <span>
              {downloadingZip
                ? tr('Zipping App...', 'ZIP होत आहे...')
                : tr('Download ZIP', 'ZIP डाउनलोड करा')}
            </span>
          </button>

          <button
            type="button"
            onClick={handleCopyShareLink}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-4 py-2.5 text-xs sm:text-sm font-medium text-[#18201B] dark:text-[#F1F5F2] hover:border-[#1B5E3A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedLink ? (
              <>
                <Check className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80]" />
                <span>{tr('Link Copied!', 'लिंक कॉपी झाली!')}</span>
              </>
            ) : (
              <>
                <Share2 className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80]" />
                <span>{tr('Share App Link', 'ॲप लिंक शेअर करा')}</span>
              </>
            )}
          </button>
        </div>
      </div>
      {zipError && (
        <p className="mt-2 text-xs text-[#B91C1C] dark:text-[#F87171]">{zipError}</p>
      )}

      {showGuide && (
        <DownloadAppGuideModal
          onClose={() => setShowGuide(false)}
          isIOS={isIOS}
          isAndroid={isAndroid}
          isInIframe={isInIframe}
          isInstallable={isInstallable}
          onTriggerNativeInstall={install}
        />
      )}
    </section>
  );
};

export const AppUpdateBanner: React.FC<{ updater: AppUpdaterState }> = ({
  updater,
}) => {
  const { tr } = useLanguage();
  const {
    currentVersion,
    latestVersion,
    updateNotes,
    isOnline,
    connectionKind,
    autoUpdateMode,
    setAutoUpdateMode,
    hasPendingUpdate,
    isUpdating,
    justUpdatedVersion,
    dismissJustUpdated,
    applyUpdate,
  } = updater;

  if (justUpdatedVersion && !hasPendingUpdate) {
    return (
      <div
        role="status"
        className="bg-[#F3F8F4] dark:bg-[#16271D] border-b border-[#B7D6C2] dark:border-[#2C543B] text-[#18201B] dark:text-[#F1F5F2] px-4 py-2.5 text-xs"
      >
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80] shrink-0" />
            <span>
              {tr('App updated automatically to ', 'ॲप आपोआप अपडेट झाले आहे: ')}
              <strong className="font-mono">v{justUpdatedVersion}</strong>.
            </span>
          </div>
          <button
            type="button"
            onClick={dismissJustUpdated}
            className="text-xs font-medium text-[#1B5E3A] dark:text-[#4ADE80] hover:underline cursor-pointer"
          >
            {tr('Dismiss', 'बंद करा')}
          </button>
        </div>
      </div>
    );
  }

  if (!hasPendingUpdate) {
    return null;
  }

  const waitingForWifi =
    isOnline && autoUpdateMode === 'wifi_only' && connectionKind === 'cellular';

  return (
    <div
      role="alert"
      className="bg-[#FDF8F3] dark:bg-[#231B12] border-b border-[#E7C89C] dark:border-[#5C3D1E] text-[#18201B] dark:text-[#F1F5F2] px-4 py-3 text-xs"
    >
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {isOnline ? (
            <Wifi className="w-4 h-4 text-[#92400E] dark:text-[#FBBF24] shrink-0 mt-0.5" />
          ) : (
            <WifiOff className="w-4 h-4 text-[#92400E] dark:text-[#FBBF24] shrink-0 mt-0.5" />
          )}
          <div className="space-y-0.5">
            <p className="font-bold text-[#92400E] dark:text-[#FBBF24]">
              {tr('Update Available · Running ', 'नवीन अपडेट उपलब्ध · सध्याची आवृत्ती ')}
              <span className="font-mono">v{currentVersion}</span> →{' '}
              <span className="font-mono">v{latestVersion}</span>
            </p>
            <p className="text-[#354039] dark:text-[#E5D3BD]">
              {!isOnline
                ? tr(
                    'You are currently offline. The app will auto-update as soon as you connect to Wi-Fi or Internet.',
                    'तुम्ही सध्या ऑफलाइन आहात. Wi-Fi किंवा इंटरनेट सुरू होताच ॲप आपोआप अपडेट होईल.'
                  )
                : waitingForWifi
                ? tr(
                    'Waiting for Wi-Fi connection (Wi-Fi Only mode active). Tap Update Now to update on mobile data.',
                    'Wi-Fi कनेक्शनची प्रतीक्षा आहे. मोबाइल डेटावर अपडेट करण्यासाठी "आता अपडेट करा" दाबा.'
                  )
                : isUpdating
                ? tr('Installing the latest update now...', 'नवीन अपडेट इन्स्टॉल होत आहे...')
                : updateNotes}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={autoUpdateMode}
            onChange={(e) => setAutoUpdateMode(e.target.value as AutoUpdateMode)}
            aria-label={tr('Auto-update network preference', 'ऑटो-अपडेट नेटवर्क प्राधान्य')}
            className="min-h-[36px] rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-2.5 text-xs text-[#18201B] dark:text-[#F1F5F2]"
          >
            <option value="all">{tr('Auto-update: Wi-Fi & Internet', 'ऑटो-अपडेट: Wi-Fi व इंटरनेट')}</option>
            <option value="wifi_only">{tr('Auto-update: Wi-Fi Only', 'ऑटो-अपडेट: फक्त Wi-Fi')}</option>
            <option value="manual">{tr('Manual Update Only', 'फक्त मॅन्युअल अपडेट')}</option>
          </select>

          <button
            type="button"
            disabled={!isOnline || isUpdating}
            onClick={applyUpdate}
            className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#1B5E3A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#154A2E] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
            <span>{isUpdating ? tr('Updating...', 'अपडेट होत आहे...') : tr('Update Now', 'आता अपडेट करा')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const OfflineIndicator: React.FC<{ hasPendingUpdate?: boolean }> = ({
  hasPendingUpdate,
}) => {
  const { tr } = useLanguage();
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#B45309] px-3.5 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>
        {hasPendingUpdate
          ? tr(
              'Offline — Update queued for next Wi-Fi / Internet connection',
              'ऑफलाइन — पुढील Wi-Fi / इंटरनेट कनेक्शनवर अपडेट होईल'
            )
          : tr(
              'Offline Mode — Viewing cached catalog & alerts',
              'ऑफलाइन मोड — जतन केलेली उत्पादने व सूचना पहा'
            )}
      </span>
    </div>
  );
};
