import React, { useState, useEffect, useRef } from 'react';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const Notes = ({ isOpen, onClose, userId }: { isOpen: boolean; onClose: () => void; userId: string }) => {
  const [notes, setNotes] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const storageKey = `notes_${userId}`;
  const MAX_NOTE_LENGTH = 10000;

  // Keep the latest close callback without restarting the focus effect.
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (isOpen) {
      try {
        const savedNotes = localStorage.getItem(storageKey);
        setNotes(savedNotes || '');
      } catch (e) {
        console.error('Unable to read notes from local storage', e);
        setNotes('');
      }
    }
  }, [isOpen, userId, storageKey]);

  useEffect(() => {
    if (!isOpen) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;

    const getFocusable = (): HTMLElement[] => {
      if (!dialog) return [];
      return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
    };

    // Start in the note field, not on the close button.
    const textarea = dialog?.querySelector('textarea');
    textarea?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Ignore Escape while an input method editor is composing.
        if (e.isComposing) return;
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;

      const items = getFocusable();
      if (!items.length) return;

      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const inside = !!active && !!dialog?.contains(active);

      if (e.shiftKey && (!inside || active === first)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (!inside || active === last)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [isOpen]);

  const handleNoteChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    let newValue = e.target.value;
    if (newValue.length > MAX_NOTE_LENGTH) {
      newValue = newValue.substring(0, MAX_NOTE_LENGTH);
    }
    setNotes(newValue);
    try {
      localStorage.setItem(storageKey, newValue);
    } catch (e) {
      console.error('Unable to save notes to local storage', e);
    }
  };

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center cursor-pointer"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className="bg-surface-dark rounded-lg shadow-2xl w-full max-w-md mx-4 cursor-default animate-fade-in"
        role="dialog"
        aria-modal="true"
        aria-labelledby="notes-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 flex justify-between items-center border-b border-white/10">
          <h2 id="notes-modal-title" className="text-lg font-bold">Notes</h2>
          <button
            onClick={onClose}
            aria-label="Close Notes"
            title="Close (Esc)"
            className="rounded-full p-1 hover:bg-white/10 transition-colors"
          >
            <span className="material-symbols-outlined" aria-hidden="true">close</span>
          </button>
        </div>
        <textarea
          value={notes}
          onChange={handleNoteChange}
          maxLength={MAX_NOTE_LENGTH}
          className="w-full h-64 bg-input-dark p-4 text-white resize-none focus:outline-none focus:ring-2 focus:ring-primary/50"
          placeholder="Jot down your notes here..."
          aria-labelledby="notes-modal-title"
          aria-describedby="notes-char-count"
        ></textarea>
        <div className="flex justify-between items-center px-4 pb-4">
          <div className="flex items-center gap-1.5 opacity-80">
            <span className="material-symbols-outlined text-[14px] text-green-500" aria-hidden="true">check_circle</span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Saved to device</span>
          </div>
          <div id="notes-char-count" className="text-right text-xs text-gray-500">
            {notes.length}/{MAX_NOTE_LENGTH}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Notes;
