import React from 'react';
import { Music2 } from 'lucide-react';
import { buildCoverGradientStyle } from '../../storage/coverArt';

interface CoverArtProps {
  coverUrl?: string;
  seed: string;
  alt: string;
  className?: string;
  iconSize?: number;
}

export const CoverArt: React.FC<CoverArtProps> = ({
  coverUrl,
  seed,
  alt,
  className = 'w-11 h-11 rounded-lg',
  iconSize = 18,
}) => {
  if (coverUrl) {
    return (
      <img
        src={coverUrl}
        alt={alt}
        loading="lazy"
        className={`object-cover shrink-0 bg-[#15151B] select-none ${className}`}
      />
    );
  }

  return (
    <div
      style={{ background: buildCoverGradientStyle(seed) }}
      className={`shrink-0 flex items-center justify-center border border-white/10 select-none ${className}`}
      aria-label={alt}
    >
      <Music2 size={iconSize} className="text-white/80 drop-shadow" />
    </div>
  );
};
