import { useLayoutEffect, useRef } from 'react';
import renderMathInElement from 'katex/contrib/auto-render';

// Tekst skrevet af en elev eller træner (kommentar, feedback): vises som ren tekst (ingen HTML), med linjeskift,
// og matematik i $…$, $$…$$, \( \) og \[ \] sættes med KaTeX.
export default function UserText({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.textContent = text;
    renderMathInElement(el, {
      delimiters: [
        { left: '$$', right: '$$', display: true }, { left: '\\[', right: '\\]', display: true },
        { left: '$', right: '$', display: false }, { left: '\\(', right: '\\)', display: false },
      ],
      throwOnError: false,
    });
  }, [text]);
  return <div ref={ref} className={'prose-math whitespace-pre-wrap break-words ' + (className ?? '')} />;
}
