import React from 'react';
import { getTextDir } from '../../utils/bidi';

interface BidiTextProps {
  children: string;
  className?: string;
  as?: 'span' | 'p' | 'div' | 'h1' | 'h2' | 'h3';
  title?: string;
}

/** Ensures mixed Arabic (RTL) and English (LTR) metadata renders cleanly. */
export const BidiText: React.FC<BidiTextProps> = ({
  children,
  className = '',
  as: Tag = 'span',
  title,
}) => {
  return (
    <Tag
      dir={getTextDir(children)}
      className={`bidi-text ${className}`}
      title={title ?? children}
    >
      {children}
    </Tag>
  );
};
