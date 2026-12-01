import { useEffect, useId, useState } from 'react';

const OPEN_EVENT = 'issue-detail-open';

/**
 * Tarea abierta en el panel lateral. Panel QA y Filtros JS tienen varias tablas:
 * al abrir una tarea en una, las demás cierran su panel para que solo haya uno.
 */
export default function useDetailPanel() {
  const id = useId();
  const [detailKey, setDetailKey] = useState(null);

  useEffect(() => {
    function handleOpen(e) {
      if (e.detail !== id) setDetailKey(null);
    }
    window.addEventListener(OPEN_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_EVENT, handleOpen);
  }, [id]);

  function openDetail(key) {
    if (key) window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }));
    setDetailKey(key);
  }

  return [detailKey, openDetail];
}
