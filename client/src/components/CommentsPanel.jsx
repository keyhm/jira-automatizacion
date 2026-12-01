import useAnchoredMenu from '../hooks/useAnchoredMenu';
import useComments from '../hooks/useComments';
import { CommentList, CommentComposer } from './CommentsThread';

export default function CommentsPanel({ issueKey, commentCount, onCountChanged }) {
  const { triggerRef, open, style, toggle, close } = useAnchoredMenu({ width: 420, estimatedHeight: 420 });
  const thread = useComments(issueKey, onCountChanged);

  function openPanel() {
    const wasOpen = open;
    toggle();
    if (!wasOpen && !thread.comments) thread.load();
  }

  return (
    <div className="inline-block text-left">
      <button
        ref={triggerRef}
        type="button"
        onClick={openPanel}
        className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-indigo-600"
      >
        <span>💬</span>
        {commentCount > 0 ? commentCount : ''}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={close} />
          <div
            style={style}
            className="fixed z-20 flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="shrink-0 border-b border-slate-100 px-3 py-2">
              <p className="text-xs font-semibold text-slate-500">Comentarios de {issueKey}</p>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
              <CommentList thread={thread} />
            </div>

            <div className="shrink-0 border-t border-slate-100 p-2">
              <CommentComposer thread={thread} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
