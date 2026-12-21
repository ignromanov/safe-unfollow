import { useEffect, useRef, useState } from 'react';

/** A drag that carries files. Text and links dragged across the page carry none. */
function carriesFiles(event: DragEvent): boolean {
  return event.dataTransfer?.types.includes('Files') ?? false;
}

/**
 * Makes the whole window a drop target for one file while `enabled`. Returns whether a file is
 * being dragged over the page right now.
 *
 * When disabled it touches nothing, so the browser's own handling stands.
 */
export function usePageFileDrop(enabled: boolean, onFile: (file: File) => void): boolean {
  const [isDragging, setIsDragging] = useState(false);
  // The latest callback, read at drop time, so the listeners are attached once per enable.
  const onFileRef = useRef(onFile);
  useEffect(() => {
    onFileRef.current = onFile;
  }, [onFile]);

  useEffect(() => {
    if (!enabled) return;
    // dragenter and dragleave fire for every element the pointer crosses; the depth tells the
    // last leave (off the window) from a move between two children.
    let depth = 0;
    const enter = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      depth += 1;
      setIsDragging(true);
    };
    const over = (event: DragEvent) => {
      // Without this the browser refuses the drop, or opens the file in place of the page.
      if (carriesFiles(event)) event.preventDefault();
    };
    const leave = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setIsDragging(false);
    };
    const drop = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setIsDragging(false);
      const file = event.dataTransfer?.files[0];
      if (file) onFileRef.current(file);
    };

    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [enabled]);

  // Disabling mid-drag must not leave the overlay standing.
  return enabled && isDragging;
}
