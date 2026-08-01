import { Fragment, type ReactNode } from "react";

export function parseMarkdownHeading(value: string): { level: number; text: string } | undefined {
  const match = value.trim().match(/^(#{1,6})\s*(.*)$/);
  if (!match) return undefined;
  return {
    level: match[1].length,
    text: match[2].trim(),
  };
}

function inlineContent(value: string): ReactNode[] {
  return value.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    return <Fragment key={index}>{part}</Fragment>;
  });
}

export function MessageContent({ content }: { content: string }) {
  const lines = content.split("\n");
  const blocks: ReactNode[] = [];

  for (let index = 0; index < lines.length;) {
    const trimmed = lines[index].trim();
    const bullet = trimmed.match(/^[-*]\s+(.+)/);
    const heading = parseMarkdownHeading(trimmed);

    if (heading) {
      if (heading.text) {
        const Heading = heading.level === 1 ? "h2" : "h3";
        blocks.push(
          <Heading key={`heading-${index}`} className="message-heading">
            {inlineContent(heading.text)}
          </Heading>,
        );
      }
      index += 1;
      continue;
    }

    if (bullet) {
      const items: string[] = [];
      const startIndex = index;
      while (index < lines.length) {
        const match = lines[index].trim().match(/^[-*]\s+(.+)/);
        if (!match) break;
        items.push(match[1]);
        index += 1;
      }
      blocks.push(
        <ul key={`list-${startIndex}`} className="message-list">
          {items.map((item, itemIndex) => (
            <li key={`${itemIndex}-${item}`}>{inlineContent(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (!trimmed) {
      blocks.push(<span key={`space-${index}`} className="message-space" aria-hidden="true" />);
    } else {
      blocks.push(<p key={`paragraph-${index}`}>{inlineContent(trimmed)}</p>);
    }
    index += 1;
  }

  return (
    <div className="message-content">{blocks}</div>
  );
}
