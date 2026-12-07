import useSWR from 'swr';

const fetcher = async (url: string) => {
  const r = await fetch(url);
  if (!r.ok) {
    throw new Error("Gagal memuat komentar");
  }
  return r.json();
};

export interface TaskComment {
  id: string;
  taskId: string;
  authorId: string;
  author: { id: string; name?: string | null; username: string; avatar: string | null };
  content: string;
  createdAt: string;
}

export function useTaskComments(taskId: string | null) {
  const { data, error, mutate } = useSWR<{ comments: TaskComment[] }>(
    taskId ? `/api/tasks/${taskId}/comments` : null,
    fetcher
  );
  return {
    comments: data?.comments ?? [],
    isLoading: !data && !error,
    mutate,
  };
}
