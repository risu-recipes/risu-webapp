import type { FC } from "react";
import type { PrintLayout } from "./printLayout";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { decidePrintLayout, PRINT_WIDTH_MM, printPageHeightPx } from "./printLayout";
import { imagesReady, PRINT_REQUEST_EVENT } from "./printRequest";
import { PrintSheet } from "./printSheet";

/**
 * The recipe laid out for paper, the only thing a print shows. Nothing is drawn until the recipe is printed the first
 * time; from then on it stays, hidden on screen, because Chrome on Android sends `afterprint` before it captures the page.
 * Every print measures again which layout fits (the side column version is drawn off screen and compared with a page):
 * the Print entry measures first, waits for the logo and then opens the dialog; Ctrl+P measures during `beforeprint`.
 */
export const PrintRecipe: FC = () => {
  const [layout, setLayout] = useState<PrintLayout | null>(null);
  const [isMeasuring, setIsMeasuring] = useState(false);
  const [isPrintQueued, setIsPrintQueued] = useState(false);
  const probeRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // True while our own window.print() runs, so its `beforeprint` does not measure a second time
  const isOpeningDialogRef = useRef(false);

  useEffect(() => {
    const onRequest = () => {
      setIsMeasuring(true);
      setIsPrintQueued(true);
    };
    const onBeforePrint = () => {
      if (isOpeningDialogRef.current) return;
      // The browser lays the page out right after this event, so the layout has to be in the DOM by then
      // eslint-disable-next-line react/dom-no-flush-sync
      flushSync(() => setIsMeasuring(true));
    };
    window.addEventListener(PRINT_REQUEST_EVENT, onRequest);
    window.addEventListener("beforeprint", onBeforePrint);
    return () => {
      window.removeEventListener(PRINT_REQUEST_EVENT, onRequest);
      window.removeEventListener("beforeprint", onBeforePrint);
    };
  }, []);

  useLayoutEffect(() => {
    if (!isMeasuring || !probeRef.current) return;
    setLayout(decidePrintLayout(probeRef.current.offsetHeight, printPageHeightPx()));
    setIsMeasuring(false);
  }, [isMeasuring]);

  useEffect(() => {
    if (!isPrintQueued || isMeasuring || !layout) return;
    let isCancelled = false;
    void imagesReady(rootRef.current).then(() => {
      if (isCancelled) return;
      setIsPrintQueued(false);
      isOpeningDialogRef.current = true;
      try {
        window.print();
      } finally {
        isOpeningDialogRef.current = false;
      }
    });
    return () => {
      isCancelled = true;
    };
  }, [isPrintQueued, isMeasuring, layout]);

  return (
    <>
      {isMeasuring &&
        createPortal(
          <div ref={probeRef} className="print-probe" aria-hidden="true" style={{ width: `${PRINT_WIDTH_MM}mm` }}>
            <PrintSheet layout="side" />
          </div>,
          document.body
        )}
      {layout &&
        createPortal(
          <div ref={rootRef} data-print-root="">
            <PrintSheet layout={layout} />
          </div>,
          document.body
        )}
    </>
  );
};
