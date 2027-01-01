import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';

type ToastKind = 'success' | 'warning' | 'info';
type ToastData = { id: number; text: string; kind: ToastKind };
const toastEvent = 'yb-toast';
let nextId = 0;

export function notify(text: string, kind: ToastKind = 'success') {
  window.dispatchEvent(new CustomEvent<ToastData>(toastEvent, { detail: { id: ++nextId, text, kind } }));
}

export function useToastFeedback(text: string | undefined, kind: ToastKind) {
  useEffect(() => { if (text) notify(text, kind); }, [text, kind]);
}

function Toast({ item, remove }: { item: ToastData; remove: (id: number) => void }) {
  const [leaving, setLeaving] = useState(false);
  const [distance, setDistance] = useState(0);
  const pointer = useRef<{ id: number; start: number; distance: number } | undefined>(undefined);
  const Icon = item.kind === 'success' ? CheckCircle2 : item.kind === 'warning' ? AlertCircle : Info;

  useEffect(() => {
    const timer = window.setTimeout(() => setLeaving(true), 4500);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => remove(item.id), 230);
    return () => window.clearTimeout(timer);
  }, [item.id, leaving, remove]);

  function finish(event: PointerEvent<HTMLDivElement>) {
    const drag = pointer.current;
    if (!drag || drag.id !== event.pointerId) return;
    pointer.current = undefined;
    if (Math.abs(drag.distance) >= 28) setLeaving(true);
    else setDistance(0);
  }

  return (
    <div className={`shop-toast ${leaving ? 'shop-toast-leaving' : ''}`} data-kind={item.kind}>
      <div className="shop-toast-body" style={{ transform: `translateX(${distance}px)` }}
        onPointerDown={event => {
          if ((event.target as HTMLElement).closest('button')) return;
          pointer.current = { id: event.pointerId, start: event.clientX, distance: 0 };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => {
          if (pointer.current?.id !== event.pointerId) return;
          pointer.current.distance = event.clientX - pointer.current.start;
          setDistance(pointer.current.distance);
        }}
        onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
        <Icon size={20} className="shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 break-words" role={item.kind === 'warning' ? 'alert' : 'status'}>{item.text}</span>
        <button type="button" className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-black/5" aria-label="Dispensar notificação" onClick={() => setLeaving(true)}><X size={17} aria-hidden /></button>
      </div>
    </div>
  );
}

export function ToastViewport() {
  const [items, setItems] = useState<ToastData[]>([]);
  const viewport = useRef<HTMLDivElement>(null);
  const remove = useRef((id: number) => setItems(current => current.filter(item => item.id !== id))).current;

  useEffect(() => {
    function receive(event: Event) {
      const item = (event as CustomEvent<ToastData>).detail;
      setItems(current => [...current.filter(entry => entry.text !== item.text).slice(-2), item]);
    }
    window.addEventListener(toastEvent, receive);
    return () => window.removeEventListener(toastEvent, receive);
  }, []);

  useEffect(() => {
    const node = viewport.current;
    if (!node || !node.showPopover) return;
    if (items.length) {
      if (node.matches(':popover-open')) node.hidePopover();
      node.showPopover();
    } else if (node.matches(':popover-open')) node.hidePopover();
  }, [items]);

  return <div ref={viewport} popover="manual" className="shop-toast-viewport" hidden={!items.length}>
    {items.map(item => <Toast key={item.id} item={item} remove={remove} />)}
  </div>;
}
