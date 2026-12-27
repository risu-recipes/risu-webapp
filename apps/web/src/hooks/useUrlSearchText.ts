import { useEffect, useRef, useState } from "react";

/** Typing pause before the text reaches the URL */
export const searchDelayMs = 300;

/** Typed text reaches the URL after a pause (cleared: at once); outside URL changes replace it */
export function useUrlSearchText(urlText: string, write: (text: string) => void) {
  const [searchText, setSearchText] = useState(urlText);
  const [seenUrlText, setSeenUrlText] = useState(urlText);
  // The URL may trim it; on arrival the field may hold a newer letter that must stay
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
      // Set with the write: the next letter may be typed before the URL changes
      // eslint-disable-next-line react/set-state-in-effect
      send();
      return;
    }
    const timer = setTimeout(send, searchDelayMs);
    return () => clearTimeout(timer);
  }, [searchText, urlText]);

  return { searchText, setSearchText };
}
