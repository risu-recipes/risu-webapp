import { useEffect, useRef, useState } from "react";

/** How long typing has to pause before the text reaches the URL (and so the request or the list) */
export const searchDelayMs = 300;

/**
 * The text of a search field that lives in the URL. The field is typed into directly; once typing pauses
 * `write` puts the text into the URL, and a cleared field is written at once. When the URL changes by itself
 * (back/forward, a link) its text replaces the typed one. `urlText` is what the URL holds now.
 */
export function useUrlSearchText(urlText: string, write: (text: string) => void) {
  const [searchText, setSearchText] = useState(urlText);
  const [seenUrlText, setSeenUrlText] = useState(urlText);
  // The text on its way to the URL (which may trim it): when it arrives, the field may already hold the next letter,
  // which must stay
  const [written, setWritten] = useState<string | null>(null);
  if (seenUrlText !== urlText) {
    setSeenUrlText(urlText);
    if (urlText.trim() !== written?.trim()) setSearchText(urlText);
    setWritten(null);
  }
  const writeRef = useRef(write);
  useEffect(() => {
    writeRef.current = write;
  });

  useEffect(() => {
    if (searchText === urlText) return;
    const send = () => {
      setWritten(searchText);
      writeRef.current(searchText);
    };
    if (searchText.trim() === "") {
      // Noted in the same step as it is written: the next letter may be typed before the URL has changed
      // eslint-disable-next-line react/set-state-in-effect
      send();
      return;
    }
    const timer = setTimeout(send, searchDelayMs);
    return () => clearTimeout(timer);
  }, [searchText, urlText]);

  return { searchText, setSearchText };
}
