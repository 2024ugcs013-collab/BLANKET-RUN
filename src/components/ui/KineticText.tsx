"use client";

import React from "react";

export interface KineticTextProps {
  text: string;
  className?: string;
  /** Delay step between words in milliseconds for the mist reveal. */
  stepMs?: number;
}

export function KineticText({
  text,
  className = "",
  stepMs = 75,
}: KineticTextProps) {
  const words = text.split(" ");

  return (
    <span className={className} aria-label={text}>
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          aria-hidden="true"
          className="winter-word-rise inline-block mr-[0.26em] last:mr-0"
          style={{ animationDelay: `${80 + idx * stepMs}ms` }}
        >
          {word}
        </span>
      ))}
    </span>
  );
}
