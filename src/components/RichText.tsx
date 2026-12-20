import katex from "katex";
import "katex/dist/katex.min.css";

/**
 * Renders plain text with $inline$ and $$display$$ LaTeX. Text outside math is rendered as React text
 * (escaped); only KaTeX output is injected as HTML, with trust disabled. Chemistry: use \ce-less
 * notation such as H_2O / CO_2 / x^2 inside $...$.
 */
export function RichText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(/(\$\$[^$]+\$\$|\$[^$\n]+\$)/g);
  return (
    <span className={className} style={{ whiteSpace: "pre-wrap" }}>
      {parts.map((p, i) => {
        const display = p.startsWith("$$") && p.endsWith("$$") && p.length > 4;
        const inline = !display && p.startsWith("$") && p.endsWith("$") && p.length > 2;
        if (!display && !inline) return <span key={i}>{p}</span>;
        const html = katex.renderToString(p.slice(display ? 2 : 1, display ? -2 : -1), {
          throwOnError: false, displayMode: display, trust: false, strict: "ignore",
        });
        return <span key={i} dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </span>
  );
}
