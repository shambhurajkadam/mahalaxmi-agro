import React, { useState } from 'react';
import { Sprout } from 'lucide-react';

interface SafeImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackLabel,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EEF2ED] text-[#3B5242] p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Sprout className="w-7 h-7 opacity-70 mb-1.5" />
        {fallbackLabel && (
          <span className="text-xs font-medium text-[#525E55] line-clamp-2 max-w-[14rem]">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
