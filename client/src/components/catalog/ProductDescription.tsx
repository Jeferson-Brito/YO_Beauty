import Markdown from 'react-markdown';

export function ProductDescription({ value }: { value: string }) {
  return (
    <div className="whitespace-pre-line break-words leading-7 text-ink-700 [&_a]:underline [&_ol]:list-decimal [&_ul]:list-disc [&_li]:ml-5 [&_p+p]:mt-2">
      <Markdown skipHtml disallowedElements={['img']}>{value}</Markdown>
    </div>
  );
}
