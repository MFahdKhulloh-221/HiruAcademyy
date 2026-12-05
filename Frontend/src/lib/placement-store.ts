"use client";

import { useEffect, useState } from "react";
import { apiRequest, ApiError } from "@/lib/api";
import { useAuth } from "@/components/auth-provider";
import type { ServerAttempt } from "@/lib/assessment-attempt";

export const placementUnavailable = "Placement Test sedang disiapkan. Silakan coba lagi nanti.";
export const placementPaused = "Placement Test dijeda sementara. Silakan coba lagi nanti.";

type Publication = { status: "active" | "unavailable" | "paused"; valid_question_count: number; minimum_questions: number; reason?: "missing_config" | "manual_pause" | "invalid_config" | "insufficient_questions" | null; message?: string | null };
type PublishedPlacement = { config: { introHeading: string; durationMinutes: number | null; adaptive?: boolean; questionCount: number; description: string; isReady: boolean; unavailableNotice?: string } | null; loading: boolean; error?: string };
type PlacementPayload = { intro_heading: string; duration_minutes: number | null; adaptive?: boolean; question_count?: number; description: string; is_ready?: boolean; publication?: Publication; questions?: unknown[] };
export function usePublishedPlacement(): PublishedPlacement {
  const { loading: authLoading, authenticated } = useAuth();
  const [state, setState] = useState<PublishedPlacement>({ config: null, loading: true });
  useEffect(() => {
    if (authLoading) return;
    const controller = new AbortController();
    apiRequest<{ data: PlacementPayload }>("/api/placement", { signal: controller.signal }).then(({ data }) => {
      if (controller.signal.aborted) return;
      const { publication } = data;
      const isReady = publication ? publication.status === "active" : data.is_ready === true;
      setState({ loading: false, config: {
        introHeading: data.intro_heading, description: data.description, durationMinutes: data.duration_minutes,
        adaptive: data.adaptive, questionCount: data.question_count ?? publication?.valid_question_count ?? data.questions?.length ?? 0, isReady,
        unavailableNotice: isReady ? undefined : (typeof publication?.message === "string" && publication.message.trim()) || (publication?.status === "paused" || publication?.reason === "manual_pause" ? placementPaused : placementUnavailable),
      } });
    }).catch(error => { if (!controller.signal.aborted) setState({ config: null, loading: false, error: error instanceof ApiError && error.status === 404 ? placementUnavailable : (error instanceof Error ? error.message : "Permintaan belum berhasil. Silakan coba lagi.") }); });
    return () => controller.abort();
  }, [authLoading, authenticated]);
  return state;
}

export function useCurrentPlacementAttempt(urlAttempt: string | null) {
  const { loading, user } = useAuth();
  const studentId = !urlAttempt && user?.role === "student" ? user.id : undefined;
  const [current, setCurrent] = useState<{ studentId: number | string; attemptId?: string }>();
  useEffect(() => {
    if (loading || studentId === undefined) return;
    const controller = new AbortController();
    apiRequest<{ data: Pick<ServerAttempt, "id" | "status"> | null }>("/api/placement/attempts/current", { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setCurrent({ studentId, attemptId: data?.status === "in_progress" ? String(data.id) : undefined });
    }).catch(() => {
      if (!controller.signal.aborted) setCurrent({ studentId });
    });
    return () => controller.abort();
  }, [studentId, loading]);
  const resolved = current?.studentId === studentId;
  return { attemptId: urlAttempt ?? (resolved ? current?.attemptId : undefined), loading: !urlAttempt && (loading || (studentId !== undefined && !resolved)) };
}
