import { useState } from 'react';
import { tiptapToAdf, isEmptyDoc } from '../lib/adf';

// Borradores sin enviar, por tarea: se conservan al cerrar el panel o pasar a
// otra tarea (mientras no se recargue la página).
const drafts = new Map();

/**
 * Comentarios de una tarea: carga, envío, borrado y el borrador que se está
 * escribiendo. Lo usan el panel 💬 de la tabla y el panel de detalle.
 */
export default function useComments(issueKey, onCountChanged) {
  const [comments, setComments] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [doc, setDocState] = useState(() => drafts.get(issueKey) ?? null);
  const [editorKey, setEditorKey] = useState(0);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  function setDoc(next) {
    if (next && !isEmptyDoc(next)) drafts.set(issueKey, next);
    else drafts.delete(issueKey);
    setDocState(next);
  }

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/issues/${issueKey}/comments`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setComments(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function uploadImage(file) {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`/api/issues/${issueKey}/attachments`, { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return { src: `/api/attachments/${data.id}/content`, id: data.id };
  }

  const hasDraft = Boolean(doc) && !isEmptyDoc(doc);

  async function send() {
    if (!hasDraft || !comments) return;

    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/issues/${issueKey}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adf: tiptapToAdf(doc) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const updated = [data, ...comments];
      setComments(updated);
      onCountChanged(updated.length);
      setDoc(null);
      setEditorKey((k) => k + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  async function remove(commentId) {
    setDeletingId(commentId);
    setError(null);
    try {
      const res = await fetch(`/api/issues/${issueKey}/comments/${commentId}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error);
      }
      const updated = comments.filter((c) => c.id !== commentId);
      setComments(updated);
      onCountChanged(updated.length);
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  return {
    comments,
    loading,
    error,
    doc,
    setDoc,
    editorKey,
    hasDraft,
    sending,
    deletingId,
    load,
    uploadImage,
    send,
    remove,
  };
}
