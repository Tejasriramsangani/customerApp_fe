"use client";

import React, { useState } from 'react';
import Image from 'next/image';

export interface CatalogImageProps {
  src: string | null | undefined;
  alt: string;
  fallbackEmoji: string;
  width?: number;
  height?: number;
  sizes?: string;
  className?: string;
  imageClassName?: string;
  emojiClassName?: string;
  priority?: boolean;
}

/**
 * Robust image component for catalog categories and materials.
 * Displays authoritative Cloudinary images when available and falls back
 * immediately to the backend-provided emoji on missing URLs or network load failures.
 */
export const CatalogImage: React.FC<CatalogImageProps> = ({
  src,
  alt,
  fallbackEmoji,
  width = 64,
  height = 64,
  sizes,
  className = '',
  imageClassName = '',
  emojiClassName = '',
  priority = false,
}) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  // If no source is provided or the image failed to load, render the emoji fallback
  if (!src || failedSrc === src) {
    return (
      <span className={className} aria-label={alt || undefined} role={alt ? 'img' : undefined}>
        <span className={emojiClassName} aria-hidden={Boolean(alt)}>
          {fallbackEmoji || '♻️'}
        </span>
      </span>
    );
  }

  return (
    <span className={className}>
      <Image
        src={src}
        alt={alt}
        width={width}
        height={height}
        sizes={sizes}
        unoptimized
        loader={({ src: s }) => s}
        onError={() => setFailedSrc(src)}
        className={imageClassName}
        priority={priority}
      />
    </span>
  );
};
