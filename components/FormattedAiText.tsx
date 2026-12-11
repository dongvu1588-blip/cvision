import React from "react";

function renderInlineFormatting(line: string): React.ReactNode[] {
  const segments = line.split(/(\*\*[^*]+\*\*)/g);
  return segments.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export default function FormattedAiText({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);

  return (
    <div className="space-y-1.5">
      {lines.map((rawLine, index) => {
        const trimmed = rawLine.trim();
        if (!trimmed) {
          return <div key={index} className="h-1" />;
        }

        const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
        if (headingMatch) {
          return (
            <p key={index} className="pt-1 font-extrabold">
              {renderInlineFormatting(headingMatch[1])}
            </p>
          );
        }

        const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
        if (bulletMatch) {
          return (
            <div key={index} className="flex items-start gap-2 pl-1">
              <span className="mt-0.5 shrink-0 font-bold">•</span>
              <span>{renderInlineFormatting(bulletMatch[1])}</span>
            </div>
          );
        }

        const numberMatch = trimmed.match(/^(\d+[.)])\s+(.+)$/);
        if (numberMatch) {
          return (
            <div key={index} className="flex items-start gap-2 pl-1">
              <span className="shrink-0 font-bold">{numberMatch[1]}</span>
              <span>{renderInlineFormatting(numberMatch[2])}</span>
            </div>
          );
        }

        return <p key={index}>{renderInlineFormatting(trimmed)}</p>;
      })}
    </div>
  );
}
