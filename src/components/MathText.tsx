import React from 'react';
import katex from 'katex';

interface MathTextProps {
  text: string;
  className?: string;
}

function renderLatex(formula: string, displayMode: boolean): string {
  try {
    return katex.renderToString(formula, {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return formula;
  }
}

function renderInlineSegments(line: string, lineKey: string): React.ReactNode[] {
  // Split by inline math $...$ or bold **...**
  const tokenRegex = /(\$[^$\n]+\$|\*\*[^*\n]+\*\*)/g;
  const parts = line.split(tokenRegex);

  return parts.map((part, idx) => {
    const key = `${lineKey}-${idx}`;
    if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      const html = renderLatex(part.slice(1, -1), false);
      return (
        <span
          key={key}
          className="inline-block align-baseline"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

export const MathText: React.FC<MathTextProps> = ({ text, className = '' }) => {
  if (!text) return null;

  // Split out display math $$...$$ first
  const blocks = text.split(/(\$\$[\s\S]*?\$\$)/g);

  return (
    <div className={`leading-relaxed text-slate-700 ${className}`}>
      {blocks.map((block, bIdx) => {
        if (block.startsWith('$$') && block.endsWith('$$') && block.length > 4) {
          const html = renderLatex(block.slice(2, -2).trim(), true);
          return (
            <div
              key={`disp-${bIdx}`}
              className="my-2 overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }

        const lines = block.split('\n');
        return (
          <React.Fragment key={`blk-${bIdx}`}>
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed && lIdx > 0 && lIdx < lines.length - 1) {
                return <div key={`br-${bIdx}-${lIdx}`} className="h-2.5" />;
              }
              if (!trimmed) return null;
              return (
                <p key={`ln-${bIdx}-${lIdx}`} className="mb-1.5 last:mb-0">
                  {renderInlineSegments(line, `${bIdx}-${lIdx}`)}
                </p>
              );
            })}
          </React.Fragment>
        );
      })}
    </div>
  );
};
