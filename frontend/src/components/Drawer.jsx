import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';

// A panel over the page: from the right on a computer, from the bottom on a
// phone. The browser's own <dialog> keeps the keyboard inside and closes on Esc.
export default function Drawer({ title, onClose, children }) {
  const dialog = useRef(null);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="drawer"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // A click on the dark area hits the dialog itself, not its content.
      onMouseDown={(event) => event.target === dialog.current && onClose()}
    >
      <div className="drawer-body">
        <header>
          <h2>{title}</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
