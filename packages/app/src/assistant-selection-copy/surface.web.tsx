import {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useMemo,
  type PointerEvent,
  useState,
  type ClipboardEvent,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Button } from "@/components/ui/button";
import { QuoteSelectionContext } from "@/composer/quote-selection";
import { getOverlayRoot, useOverlayLayer } from "@/lib/overlay-root";
import { createAssistantSelectionClipboardContent } from "./content.web";

interface AssistantSelectionCopySurfaceProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

const DISPLAY_CONTENTS: CSSProperties = { display: "contents" };

function keepSelection(event: PointerEvent) {
  event.preventDefault();
}

function messageAt(node: Node) {
  return (node instanceof Element ? node : node.parentElement)?.closest(
    '[data-message-text="true"]',
  );
}

export function AssistantSelectionCopySurface({
  children,
  style,
}: AssistantSelectionCopySurfaceProps) {
  const surface = useRef<HTMLDivElement>(null);
  const quoteTarget = useContext(QuoteSelectionContext);
  const [quote, setQuote] = useState<{ text: string; left: number; top: number } | null>(null);
  const { t } = useTranslation();
  const layer = useOverlayLayer("floating");
  useEffect(() => {
    if (!quoteTarget) return;
    const hide = () => setQuote(null);
    const update = () => {
      const selection = window.getSelection();
      if (!quoteTarget.current || !selection || selection.isCollapsed || selection.rangeCount !== 1)
        return hide();
      const range = selection.getRangeAt(0);
      const start = messageAt(range.startContainer);
      const end = messageAt(range.endContainer);
      if (!start || !end || !surface.current?.contains(range.commonAncestorContainer))
        return hide();
      if (start !== end) {
        const id = start.closest("[data-message-id]")?.getAttribute("data-message-id");
        if (!id || id !== end.closest("[data-message-id]")?.getAttribute("data-message-id"))
          return hide();
      }
      const text = selection.toString();
      if (!text.trim()) return hide();
      const rect = range.getBoundingClientRect();
      if (!rect.height || rect.bottom < 0 || rect.top > window.innerHeight) return hide();
      setQuote({
        text,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - 110)),
        top: rect.top > 44 ? rect.top - 40 : Math.min(rect.bottom + 6, window.innerHeight - 38),
      });
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    document.addEventListener("selectionchange", update);
    document.addEventListener("scroll", hide, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", hide);
    return () => {
      document.removeEventListener("selectionchange", update);
      document.removeEventListener("scroll", hide, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", hide);
    };
  }, [quoteTarget]);

  const handleCopy = useCallback((event: ClipboardEvent<HTMLDivElement>) => {
    const content = createAssistantSelectionClipboardContent(window.getSelection());
    if (!content) return;
    event.preventDefault();
    event.clipboardData.setData("text/plain", content.plainText);
    event.clipboardData.setData("text/html", content.html);
  }, []);

  const position = useMemo<CSSProperties>(
    () => ({
      position: "fixed",
      left: quote?.left,
      top: quote?.top,
      zIndex: layer,
      pointerEvents: "auto",
    }),
    [quote, layer],
  );
  const applyQuote = useCallback(() => {
    if (!quote || !quoteTarget?.current) return;
    window.getSelection()?.removeAllRanges();
    setQuote(null);
    quoteTarget.current(quote.text);
  }, [quote, quoteTarget]);

  return (
    <div ref={surface} onCopy={handleCopy} style={DISPLAY_CONTENTS}>
      <View style={style}>{children}</View>
      {quote &&
        quoteTarget?.current &&
        createPortal(
          <div onPointerDown={keepSelection} style={position}>
            <Button size="sm" onPress={applyQuote}>
              {t("message.quoteSelection")}
            </Button>
          </div>,
          getOverlayRoot(),
        )}
    </div>
  );
}
