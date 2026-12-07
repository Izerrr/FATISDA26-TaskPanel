"use client";

import useSWR from "swr";

export interface DiscussionReplyItem {
  id: string;
  discussionId: string;
  authorId: string;
  author: {
    id: string;
    username: string;
    avatar: string | null;
  };
  content: string;
  createdAt: string;
}

export interface CourseDiscussionItem {
  id: string;
  courseId: string | null;
  courseName: string | null;
  prodi: string | null;
  kelas: string | null;
  title: string;
  content: string;
  isPinned: boolean;
  isSolved?: boolean;
  acceptedReplyId?: string | null;
  authorId: string;
  author: {
    id: string;
    username: string;
    avatar: string | null;
  };
  replies: DiscussionReplyItem[];
  createdAt: string;
  updatedAt: string;
}

const fetcher = async (url: string) => {
  const r = await fetch(url);
  if (!r.ok) {
    throw new Error("Gagal memuat diskusi");
  }
  return r.json();
};

export function useDiscussions(courseId?: string | null, courseName?: string | null) {
  const params = new URLSearchParams();
  if (courseId) params.set("courseId", courseId);
  if (courseName) params.set("courseName", courseName);

  const key = `/api/discussions?${params.toString()}`;

  const { data, error, isLoading, mutate } = useSWR<{ discussions: CourseDiscussionItem[] }>(key, fetcher);

  return {
    discussions: data?.discussions ?? [],
    isLoading,
    isError: Boolean(error),
    mutate,
  };
}
