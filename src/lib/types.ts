import type { Timestamp } from "firebase/firestore";

export type Role = "student" | "teacher" | "activity_lead" | "principal" | "sysadmin";
export type Capability =
  | "post.create" | "post.publish" | "post.manage_all" | "comment.moderate"
  | "competition.manage" | "achievements.manage" | "categories.manage" | "users.manage";

export type PostType = "news" | "announcement" | "photo" | "album" | "video" | "article" | "discussion" | "achievement" | "competition";
export type PostStatus = "draft" | "pending" | "scheduled" | "published" | "rejected" | "archived";

export interface Media {
  kind: "image" | "video";
  url: string;
  path: string;
  /** نسخة 720px للجوال */
  thumb?: string;
  w?: number;
  h?: number;
  poster?: string;
  duration?: number;
  alt?: string;
}

export type Block =
  | { t: "p"; text: string }
  | { t: "h"; text: string }
  | { t: "q"; text: string; cite?: string }
  | { t: "img"; url: string; path: string; caption?: string; w?: number; h?: number };

export interface Competition {
  kind: "quiz" | "poll" | "challenge";
  topic: "general" | "cultural" | "english" | "science" | "daily";
  question: string;
  options: { id: string; label: string }[];
  startsAt: Timestamp;
  endsAt: Timestamp;
  daily: boolean;
  entriesCount: number;
  tally: Record<string, number> | null;
  winners: { uid: string; name: string; className: string | null }[];
  announced: boolean;
  revealedAnswer?: string | null;
}

export interface Post {
  id: string;
  type: PostType;
  title: string;
  body: string;
  excerpt?: string;
  blocks?: Block[];
  media: Media[];
  categoryId?: string | null;
  status: PostStatus;
  visibility: "public" | "members";
  publishAt: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  authorId: string;
  authorName: string;
  authorRole: Role;
  authorRoleLabel: string;
  counts: { likes: number; comments: number; views: number };
  featured?: boolean;
  allowComments?: boolean;
  protected?: boolean;
  readMinutes?: number;
  competition?: Competition;
  reviewNote?: string;
}

export interface Comment {
  id: string;
  postId: string;
  parentId: string | null;
  authorId: string;
  authorName: string;
  authorRole: Role;
  authorRoleLabel: string;
  authorClass: string | null;
  authorAvatar?: string | null;
  body: string;
  status: "pending" | "approved" | "rejected" | "removed";
  createdAt: Timestamp | null;
}

export interface UserProfile {
  displayName: string;
  role: Role;
  title?: string;
  grade?: string;
  section?: string;
  avatar: string;
  bio?: string;
  badges: string[];
  status: "active" | "suspended";
}

export interface Achievement {
  id: string;
  kind: "student_of_week" | "class_of_week" | "achievement" | "badge" | "positive";
  title: string;
  description?: string;
  criteria: string;
  studentUid?: string | null;
  studentName?: string | null;
  className?: string | null;
  badge?: string | null;
  weekOf?: string | null;
  visibility: "public" | "members";
  awardedBy: string;
  createdAt: Timestamp;
}

export interface Category { id: string; name: string; kind: "post" | "gallery" | "article" | "competition"; order?: number }
