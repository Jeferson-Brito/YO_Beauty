import { Bold, Italic, Link2, List, ListOrdered, Redo2, Undo2 } from 'lucide-react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Markdown } from '@tiptap/markdown';
import { useEffect, useRef } from 'react';

const extensions = [StarterKit.configure({ link: { openOnClick: false, defaultProtocol: 'https' } }), Markdown];

export function ProductDescriptionEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const lastValue = useRef(value);
  const editor = useEditor({
    extensions,
    content: value,
    contentType: 'markdown',
    editorProps: {
      attributes: {
        id: 'product-description',
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-labelledby': 'product-description-label',
        class: 'min-h-32 p-3 text-sm focus-visible:outline-2 focus-visible:outline-magenta-700 [&_a]:underline [&_ul]:list-disc [&_ol]:list-decimal [&_li]:ml-5 [&_p+p]:mt-2',
      },
    },
    onUpdate({ editor }) {
      lastValue.current = editor.getMarkdown();
      onChange(lastValue.current);
    },
  });

  useEffect(() => {
    if (editor && value !== lastValue.current) {
      editor.commands.setContent(value, { contentType: 'markdown', emitUpdate: false });
      lastValue.current = value;
    }
  }, [editor, value]);

  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive('bold'),
      italic: editor?.isActive('italic'),
      bulletList: editor?.isActive('bulletList'),
      orderedList: editor?.isActive('orderedList'),
      link: editor?.isActive('link'),
      undo: editor?.can().undo(),
      redo: editor?.can().redo(),
    }),
  });

  function editLink() {
    if (!editor) return;
    const url = window.prompt('Endereço do link (https://)', editor.getAttributes('link').href ?? '');
    if (url === null) return;
    if (!url.trim()) editor.chain().focus().extendMarkRange('link').unsetLink().run();
    else if (/^https?:\/\/\S+$/i.test(url.trim())) editor.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run();
  }

  const actions = [
    { label: 'Negrito', icon: Bold, pressed: state?.bold, run: () => editor?.chain().focus().toggleBold().run() },
    { label: 'Itálico', icon: Italic, pressed: state?.italic, run: () => editor?.chain().focus().toggleItalic().run() },
    { label: 'Lista com marcadores', icon: List, pressed: state?.bulletList, run: () => editor?.chain().focus().toggleBulletList().run() },
    { label: 'Lista numerada', icon: ListOrdered, pressed: state?.orderedList, run: () => editor?.chain().focus().toggleOrderedList().run() },
    { label: 'Inserir link', icon: Link2, pressed: state?.link, run: editLink },
    { label: 'Desfazer', icon: Undo2, disabled: !state?.undo, run: () => editor?.chain().focus().undo().run() },
    { label: 'Refazer', icon: Redo2, disabled: !state?.redo, run: () => editor?.chain().focus().redo().run() },
  ];

  return (
    <div>
      <span id="product-description-label" className="text-xs font-medium">Descrição completa</span>
      <div className="mt-1 overflow-hidden rounded-md border border-blush-200 bg-white">
        <div role="group" aria-label="Formatação da descrição" className="flex flex-wrap border-b border-blush-200 bg-zinc-50">
          {actions.map(({ label, icon: Icon, run, disabled, pressed }) => (
            <button key={label} type="button" aria-label={label} aria-pressed={pressed} title={label} disabled={!editor || disabled}
              onMouseDown={event => event.preventDefault()} onClick={run}
              className="grid min-h-10 min-w-9 place-items-center hover:bg-blush-100 aria-pressed:bg-blush-100 disabled:opacity-40 xl:min-h-8 xl:min-w-8">
              <Icon aria-hidden size={15} />
            </button>
          ))}
        </div>
        <EditorContent editor={editor} />
      </div>
      {value.length > 5000 && <p className="mt-1 text-sm text-magenta-700">Reduza a descrição para até 5.000 caracteres.</p>}
    </div>
  );
}
