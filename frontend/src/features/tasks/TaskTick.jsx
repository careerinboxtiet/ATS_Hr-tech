import { useSaveTask } from '../../api/tasks.js';
import { useToast } from '../../components/Toast.jsx';

/** Finishes a task, or opens it again. The row leaves its list, so the message offers the way back. */
export function TaskTick({ task: t }) {
  const save = useSaveTask();
  const toast = useToast();
  const set = (status, options) => save.mutate({ id: t.id, status }, { onError: (err) => toast(err.message), ...options });
  const isDone = t.status === 'done';
  return (
    <label className="tick">
      <input type="checkbox" checked={save.isPending ? !isDone : isDone} disabled={save.isPending} onChange={() => set(isDone ? 'pending' : 'done', { onSuccess: () => toast(isDone ? 'Task opened again.' : 'Task done.', { label: 'Undo', onClick: () => set(t.status) }) })} />
      <span className="visually-hidden">Done: {t.title}</span>
    </label>
  );
}
