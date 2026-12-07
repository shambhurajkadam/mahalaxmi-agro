import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  ImagePlus,
  QrCode,
  RefreshCw,
  Search,
  SwitchCamera,
  X,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { Product } from '../types';
import { formatINR } from '../utils/api';

interface QrScannerModalProps {
  products: Product[];
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
  onApplySearch: (query: string) => void;
}

interface ScanMatchResult {
  rawText: string;
  exactProduct: Product | null;
  candidateProducts: Product[];
  suggestedQuery: string;
}

function matchScannedProduct(rawText: string, products: Product[]): ScanMatchResult {
  const cleaned = rawText.trim().slice(0, 300);
  let extractedId: number | null = null;
  let searchHint = cleaned;

  // 1. Try JSON label payload (e.g. {"productId": 3} or {"id": 3, "name": "..."})
  if (cleaned.startsWith('{') && cleaned.endsWith('}')) {
    try {
      const parsed = JSON.parse(cleaned) as Record<string, unknown>;
      const maybeId = Number(parsed.productId ?? parsed.id);
      if (Number.isInteger(maybeId) && maybeId > 0) {
        extractedId = maybeId;
      }
      if (typeof parsed.name === 'string' && parsed.name.trim()) {
        searchHint = parsed.name.trim();
      } else if (typeof parsed.sku === 'string' && parsed.sku.trim()) {
        searchHint = parsed.sku.trim();
      }
    } catch {
      // Fall back to plain text matching
    }
  }

  // 2. Try numeric ID or SKU/URL path patterns safely without navigating
  if (extractedId === null) {
    if (/^\d{1,6}$/.test(cleaned)) {
      extractedId = Number(cleaned);
    } else {
      const patternMatch =
        /(?:product[:=/_-]|KRS-PRD-|\/products\/|[?&]product=)(\d{1,6})/i.exec(cleaned);
      if (patternMatch) {
        extractedId = Number(patternMatch[1]);
      }
    }
  }

  if (extractedId !== null) {
    const byId = products.find((p) => p.id === extractedId) || null;
    if (byId) {
      return {
        rawText: cleaned,
        exactProduct: byId,
        candidateProducts: [byId],
        suggestedQuery: byId.name,
      };
    }
  }

  // 3. Match against product name, brand, or active ingredient description
  const lower = searchHint.toLowerCase();
  const exactName = products.find((p) => p.name.toLowerCase() === lower) || null;
  if (exactName) {
    return {
      rawText: cleaned,
      exactProduct: exactName,
      candidateProducts: [exactName],
      suggestedQuery: exactName.name,
    };
  }

  const candidates = products.filter(
    (p) =>
      p.name.toLowerCase().includes(lower) ||
      p.brand.toLowerCase().includes(lower) ||
      p.description.toLowerCase().includes(lower)
  );

  if (candidates.length === 1) {
    return {
      rawText: cleaned,
      exactProduct: candidates[0],
      candidateProducts: candidates,
      suggestedQuery: candidates[0].name,
    };
  }

  // Fallback: match significant words (>= 3 chars) if full string didn't match
  if (candidates.length === 0) {
    const tokens = lower
      .split(/[\s,;|/_-]+/)
      .filter((t) => t.length >= 3 && !['http', 'https', 'www', 'com'].includes(t));
    if (tokens.length > 0) {
      const tokenMatches = products.filter((p) => {
        const hay = `${p.name} ${p.brand} ${p.description}`.toLowerCase();
        return tokens.some((tok) => hay.includes(tok));
      });
      if (tokenMatches.length === 1) {
        return {
          rawText: cleaned,
          exactProduct: tokenMatches[0],
          candidateProducts: tokenMatches,
          suggestedQuery: tokenMatches[0].name,
        };
      }
      if (tokenMatches.length > 1) {
        return {
          rawText: cleaned,
          exactProduct: null,
          candidateProducts: tokenMatches,
          suggestedQuery: tokens[0],
        };
      }
    }
  }

  return {
    rawText: cleaned,
    exactProduct: null,
    candidateProducts: candidates,
    suggestedQuery: searchHint,
  };
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  products,
  onClose,
  onSelectProduct,
  onApplySearch,
}) => {
  const { tr, localizeStock } = useLanguage();
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'starting' | 'scanning' | 'error' | 'paused'>(
    'starting'
  );
  const [errorMsg, setErrorMsg] = useState('');
  const [scanResult, setScanResult] = useState<ScanMatchResult | null>(null);
  const [decodingImage, setDecodingImage] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastScanCheckRef = useRef<number>(0);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleDecodedText = useCallback(
    (rawText: string) => {
      stopCamera();
      setCameraState('paused');
      const matched = matchScannedProduct(rawText, products);
      if (matched.exactProduct) {
        onSelectProduct(matched.exactProduct);
        onClose();
        return;
      }
      setScanResult(matched);
    },
    [onClose, onSelectProduct, products, stopCamera]
  );

  const startCamera = useCallback(async () => {
    stopCamera();
    setScanResult(null);
    setErrorMsg('');
    setCameraState('starting');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraState('error');
      setErrorMsg(
        'Live camera access is unavailable in this browser context. You can upload a photo of the product QR label below.'
      );
      return;
    }

    let cancelled = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;

      video.srcObject = stream;
      await video.play();
      setCameraState('scanning');

      const scanFrame = (timestamp: number) => {
        if (!streamRef.current || !videoRef.current) return;

        if (
          timestamp - lastScanCheckRef.current >= 140 &&
          videoRef.current.readyState === videoRef.current.HAVE_ENOUGH_DATA
        ) {
          lastScanCheckRef.current = timestamp;
          const v = videoRef.current;
          const width = v.videoWidth;
          const height = v.videoHeight;

          if (width > 0 && height > 0) {
            if (!canvasRef.current) {
              canvasRef.current = document.createElement('canvas');
            }
            const canvas = canvasRef.current;
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(v, 0, 0, width, height);
              const imageData = ctx.getImageData(0, 0, width, height);
              const code = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (code && code.data) {
                handleDecodedText(code.data);
                return;
              }
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (err) {
      setCameraState('error');
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setErrorMsg(
          'Camera permission was denied. Allow camera access in your browser settings or upload a label photo instead.'
        );
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setErrorMsg(
          'No camera detected on this device. You can upload a photo of the QR label below.'
        );
      } else if (errName === 'NotReadableError') {
        setErrorMsg('Your camera is currently being used by another application.');
      } else {
        setErrorMsg(
          'Could not start device camera. You can upload a photo of the QR label below.'
        );
      }
    }

    return () => {
      cancelled = true;
    };
  }, [facingMode, handleDecodedText, stopCamera]);

  useEffect(() => {
    startCamera();
    return () => {
      stopCamera();
    };
  }, [startCamera, stopCamera]);

  const handleUploadQrPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setDecodingImage(true);
    setErrorMsg('');

    const reader = new FileReader();
    reader.onerror = () => {
      setDecodingImage(false);
      setErrorMsg('Could not read the selected image file.');
    };
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => {
        setDecodingImage(false);
        setErrorMsg('Unsupported image format. Please choose a clear QR code photo.');
      };
      img.onload = () => {
        const maxDim = 1200;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          setDecodingImage(false);
          setErrorMsg('Unable to process image in this browser.');
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const code = jsQR(imgData.data, imgData.width, imgData.height, {
          inversionAttempts: 'attemptBoth',
        });
        setDecodingImage(false);

        if (code && code.data) {
          handleDecodedText(code.data);
        } else {
          setErrorMsg(
            'No QR code found in that photo. Ensure the QR label is sharp and well-lit.'
          );
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-title"
    >
      <div className="relative w-full max-w-lg rounded-xl bg-white dark:bg-[#131B16] border border-[#E4E6E0] dark:border-[#243329] shadow-2xl overflow-hidden my-auto flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C]">
          <div className="flex items-center gap-2.5">
            <QrCode className="w-5 h-5 text-[#1B5E3A] dark:text-[#4ADE80]" />
            <div>
              <h2 id="qr-scanner-title" className="text-base font-bold text-[#18201B] dark:text-[#F1F5F2]">
                {tr('Scan Product Label QR', 'उत्पादन लेबल QR स्कॅन करा')}
              </h2>
              <p className="text-xs text-[#525E55] dark:text-[#A5B5AA]">
                {tr(
                  'Look up dosage, stock, and safety instructions instantly',
                  'प्रमाण, साठा आणि सुरक्षिततेची माहिती लगेच पहा'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#525E55] dark:text-[#A5B5AA] hover:bg-[#EEF2ED] dark:hover:bg-[#1E2C23] hover:text-[#18201B] dark:hover:text-[#F1F5F2] transition-colors cursor-pointer"
            aria-label={tr('Close QR scanner', 'स्कॅनर बंद करा')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Camera Viewfinder */}
          {!scanResult && (
            <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#18201B] border border-[#E4E6E0] dark:border-[#243329] flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`w-full h-full object-cover ${
                  cameraState === 'scanning' ? 'opacity-100' : 'opacity-0'
                }`}
              />

              {/* Scan Reticle Overlay */}
              {cameraState === 'scanning' && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6">
                  <div className="w-48 h-48 sm:w-56 sm:h-56 relative">
                    <span className="absolute top-0 left-0 w-7 h-7 border-t-2 border-l-2 border-white rounded-tl-md" />
                    <span className="absolute top-0 right-0 w-7 h-7 border-t-2 border-r-2 border-white rounded-tr-md" />
                    <span className="absolute bottom-0 left-0 w-7 h-7 border-b-2 border-l-2 border-white rounded-bl-md" />
                    <span className="absolute bottom-0 right-0 w-7 h-7 border-b-2 border-r-2 border-white rounded-br-md" />
                  </div>
                  <p className="mt-4 rounded-md bg-black/65 px-3 py-1 text-xs text-white">
                    {tr('Align QR code inside frame', 'QR कोड चौकटीत ठेवा')}
                  </p>
                </div>
              )}

              {cameraState === 'starting' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/85 p-6 text-center">
                  <Camera className="w-8 h-8 animate-pulse" />
                  <p className="text-sm font-medium">
                    {tr('Starting camera...', 'कॅमेरा सुरू होत आहे...')}
                  </p>
                </div>
              )}

              {cameraState === 'error' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white/90 p-6 text-center">
                  <Camera className="w-8 h-8 text-white/60" />
                  <p className="text-xs sm:text-sm leading-relaxed max-w-xs">{errorMsg}</p>
                  <button
                    type="button"
                    onClick={() => startCamera()}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-white text-[#18201B] px-4 py-2 text-xs font-semibold hover:bg-[#F3F4F1] cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{tr('Retry Camera', 'कॅमेरा पुन्हा सुरू करा')}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Non-camera error banner (e.g. photo decode error) */}
          {errorMsg && cameraState !== 'error' && (
            <div className="rounded-lg border border-[#FCA5A5] dark:border-[#6B2626] bg-[#FEF2F2] dark:bg-[#261414] px-3.5 py-2.5 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
              {errorMsg}
            </div>
          )}

          {/* Scanned Result Panel when multiple or zero exact matches found */}
          {scanResult && (
            <div className="space-y-4">
              <div className="rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-[#FBFBF9] dark:bg-[#18221C] p-4 space-y-1">
                <p className="text-xs font-medium text-[#525E55] dark:text-[#A5B5AA]">
                  {tr('Scanned Label Text', 'स्कॅन केलेला मजकूर')}
                </p>
                <p className="text-sm font-mono font-semibold text-[#18201B] dark:text-[#F1F5F2] break-all">
                  {scanResult.rawText}
                </p>
              </div>

              {scanResult.candidateProducts.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#18201B] dark:text-[#F1F5F2]">
                    {tr('Matching Products', 'जुळणारी उत्पादने')} ({scanResult.candidateProducts.length})
                  </p>
                  <div className="max-h-56 overflow-y-auto divide-y divide-[#E4E6E0] dark:divide-[#243329] rounded-lg border border-[#E4E6E0] dark:border-[#243329] bg-white dark:bg-[#131B16]">
                    {scanResult.candidateProducts.map((prod) => (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => {
                          onSelectProduct(prod);
                          onClose();
                        }}
                        className="w-full text-left p-3 hover:bg-[#FBFBF9] dark:hover:bg-[#18221C] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#18201B] dark:text-[#F1F5F2] truncate">
                            {prod.name}
                          </p>
                          <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] truncate">
                            {prod.brand} · {localizeStock(prod.stockStatus)}
                          </p>
                        </div>
                        <span className="text-xs font-mono tabular-nums font-semibold text-[#1B5E3A] dark:text-[#4ADE80] shrink-0">
                          {formatINR(prod.price)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#525E55] dark:text-[#A5B5AA] leading-relaxed">
                  {tr(
                    'No direct product ID or exact name matched this label. You can search the catalog using this text or scan another label.',
                    'या लेबलशी थेट जुळणारे उत्पादन सापडले नाही. तुम्ही हा मजकूर वापरून उत्पादन शोधू शकता किंवा पुन्हा स्कॅन करू शकता.'
                  )}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onApplySearch(scanResult.suggestedQuery);
                    onClose();
                  }}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#1B5E3A] px-4 text-xs font-semibold text-white hover:bg-[#154A2E] whitespace-nowrap cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>{tr('Search Catalog', 'उत्पादनांत शोधा')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => startCamera()}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-4 text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23] whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>{tr('Scan Again', 'पुन्हा स्कॅन करा')}</span>
                </button>
              </div>
            </div>
          )}

          {/* Action Controls Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E4E6E0] dark:border-[#243329]">
            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadQrPhoto}
                className="hidden"
              />
              <button
                type="button"
                disabled={decodingImage}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-[#FBFBF9] dark:bg-[#18221C] px-3.5 text-xs font-medium text-[#18201B] dark:text-[#F1F5F2] hover:bg-[#EEF2ED] dark:hover:bg-[#1E2C23] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <ImagePlus className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80]" />
                <span>
                  {decodingImage
                    ? tr('Reading Photo...', 'फोटो तपासत आहे...')
                    : tr('Scan From Photo', 'फोटोमधून स्कॅन')}
                </span>
              </button>

              {cameraState === 'scanning' && (
                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((prev) =>
                      prev === 'environment' ? 'user' : 'environment'
                    )
                  }
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-[#D4DCD5] dark:border-[#2C3E33] bg-white dark:bg-[#131B16] px-3 text-xs font-medium text-[#354039] dark:text-[#D5DFD8] hover:bg-[#F3F4F1] dark:hover:bg-[#1E2C23] whitespace-nowrap cursor-pointer"
                  title={tr('Switch between rear and front camera', 'पुढचा किंवा मागचा कॅमेरा निवडा')}
                >
                  <SwitchCamera className="w-4 h-4 text-[#1B5E3A] dark:text-[#4ADE80]" />
                  <span>{tr('Switch Camera', 'कॅमेरा बदला')}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              className="min-h-[44px] rounded-lg px-3.5 text-xs font-medium text-[#525E55] dark:text-[#A5B5AA] hover:text-[#18201B] dark:hover:text-[#F1F5F2] cursor-pointer"
            >
              {tr('Cancel', 'रद्द करा')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
