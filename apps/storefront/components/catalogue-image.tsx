"use client";

import Image from "next/image";
import { ImageOff } from "lucide-react";
import { useState } from "react";

type CatalogueImageProps = {
  src?: string | null;
  alt: string;
  fill?: boolean;
  sizes?: string;
  width?: number;
  height?: number;
  priority?: boolean;
  unoptimized?: boolean;
  className?: string;
  fallbackClassName?: string;
};

export function CatalogueImage({
  src, alt, fill = false, sizes, width, height, priority, unoptimized, className = "", fallbackClassName = "",
}: CatalogueImageProps) {
  const [failedSrc, setFailedSrc] = useState("");
  if (!src || failedSrc === src) {
    return <div role="img" aria-label={alt} className={`grid place-items-center bg-ivory-100 text-wine-900/35 ${fill ? "absolute inset-0" : ""} ${fallbackClassName}`}>
      <ImageOff size={28} strokeWidth={1.2} aria-hidden="true"/>
      <span className="sr-only">Image unavailable</span>
    </div>;
  }

  const imageProps = {
    src,
    sizes,
    priority,
    unoptimized,
    className,
    onError: () => setFailedSrc(src),
  };

  return fill
    ? <Image {...imageProps} alt={alt} fill/>
    : <Image {...imageProps} alt={alt} width={width ?? 800} height={height ?? 600}/>;
}
