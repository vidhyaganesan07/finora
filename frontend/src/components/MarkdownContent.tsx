// Secure Markdown rendering: raw HTML in model output is NOT rendered (no rehype-raw),
// javascript: URLs are stripped by react-markdown's default urlTransform,
// and links open in a new tab without referrer/opener.
import { Children, isValidElement, memo, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import ChartBlock from "./ChartBlock";

function textOf(node: ReactNode): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf((node.props as { children?: ReactNode }).children);
  return "";
}

// LLMs write math in several styles; normalise them so remark-math renders them correctly:
//  - a line that is only $$...$$  -> a multi-line display block
//  - \[ ... \]                    -> display block,  \( ... \) -> inline $...$
// Code blocks are left untouched.
export function normalizeMath(md: string): string {
  return md
    .split(/(```[\s\S]*?```)/g)
    .map((part) => {
      if (part.startsWith("```")) return part;
      return part
        .replace(/\\\[([\s\S]+?)\\\]/g, (_, m: string) => `\n$$\n${m.trim()}\n$$\n`)
        .replace(/\\\((.+?)\\\)/g, (_, m: string) => `$${m.trim()}$`)
        .replace(/^[ \t]*\$\$(.+?)\$\$[ \t]*$/gm, (_, m: string) => `$$\n${m.trim()}\n$$`);
    })
    .join("");
}

function MarkdownContent({ content, streaming = false }: { content: string; streaming?: boolean }) {
  return (
    <div className="prose-finora">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: true }]]}
        rehypePlugins={[rehypeKatex]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer nofollow">{children}</a>
          ),
          table: ({ children }) => (
            <div className="table-wrap"><table>{children}</table></div>
          ),
          blockquote: ({ children }) => {
            const isInsight = /^\s*key insight/i.test(textOf(Children.toArray(children)));
            return <blockquote className={isInsight ? "insight" : undefined}>{children}</blockquote>;
          },
          pre: ({ children }) => {
            const child = Children.toArray(children)[0];
            if (isValidElement(child)) {
              const props = child.props as { className?: string; children?: ReactNode };
              if (props.className?.includes("language-chart")) {
                return <ChartBlock raw={textOf(props.children)} streaming={streaming} />;
              }
            }
            return <pre>{children}</pre>;
          },
        }}
      >
        {normalizeMath(content)}
      </ReactMarkdown>
    </div>
  );
}

export default memo(MarkdownContent);
