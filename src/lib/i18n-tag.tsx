import { Fragment, type ReactNode } from 'react';

/**
 * Render a translated string containing simple `<tag>...</tag>` inline markers
 * without pulling react-i18next's `<Trans>` HTML parser into the bundle.
 */
export function renderInlineTag(
  text: string,
  tag: string,
  render: (content: string) => ReactNode
): ReactNode {
  const open = `<${tag}>`;
  const close = `</${tag}>`;
  if (!text.includes(open)) return text;

  const nodes: ReactNode[] = [];
  let cursor = 0;
  let key = 0;

  while (cursor < text.length) {
    const start = text.indexOf(open, cursor);
    if (start === -1) {
      nodes.push(text.slice(cursor));
      break;
    }
    const end = text.indexOf(close, start + open.length);
    if (end === -1) {
      nodes.push(text.slice(cursor));
      break;
    }
    if (start > cursor) {
      nodes.push(text.slice(cursor, start));
    }
    nodes.push(<Fragment key={key++}>{render(text.slice(start + open.length, end))}</Fragment>);
    cursor = end + close.length;
  }

  return nodes;
}
