import { apiRequest, ApiError } from "@/lib/api";
import type { AssessmentPassageBlock } from "@/lib/assessment-image";
import type { TryOutSessionDurations } from "@/lib/admin-assessment-store";
import { passageBlocksBody, passageBlocksError } from "@/lib/assessment-passage-blocks";
import { assessmentSessions, normalizeTryOutDurations, tryOutTimingSessions } from "@/lib/assessment-attempt";
import { jlptTryoutSessions as assessmentSessionLabels } from "@/lib/tryout-mock";
import { tryOutTimingError, assessmentImageError, assessmentPointValueError, assessmentQuestionLocation, type AssessmentImage, type AdminAssessment, type AdminAssessmentQuestion, type AdminAssessmentSummary } from "@/components/admin-assessment-fixtures";

export type AdminTryOut = AdminAssessment & { sessionPassingScores?: Record<string, number> | null };
type Question = AssessmentImage & { passage_id?: number | null; instruction?: string | null; japanese?: AdminAssessmentQuestion["japanese"] | null; id: number; session: string; question: string; options: Record<string, string>; correct_option: string; explanation: string | null; reading_passage: string | null; audio_url: string | null; point_value: number; sort_order: number; status: string };
export type TryOutCollectionCounts = { package_count: number; published_count: number; draft_count: number; levels: string[] };
export type TryOutCollection = TryOutCollectionCounts & { id: number; year: number; sort_order: number };
export type TryOutCollections = { data: TryOutCollection[]; other: TryOutCollectionCounts };
const collectionsPath = "/api/admin/try-out-collections";
export async function loadTryOutCollections(signal?: AbortSignal) {
  try {
    return await apiRequest<TryOutCollections>(collectionsPath, { signal });
  } catch (cause) {
    if (cause instanceof ApiError && cause.status >= 500) {
      throw new ApiError(cause.status, {}, `Server mengembalikan HTTP ${cause.status}. Periksa log Laravel dan status migration koleksi Try Out.`);
    }
    throw cause;
  }
}
export async function saveTryOutCollection(id: number | undefined, settings: Partial<Pick<TryOutCollection, "year" | "sort_order">>) {
  return apiRequest<TryOutCollections>(id === undefined ? collectionsPath : `${collectionsPath}/${id}`, { method: id === undefined ? "POST" : "PATCH", body: JSON.stringify(settings) });
}

export type TryOutCollectionDeletion = Pick<TryOutCollection, "year" | "package_count"> & { question_count: number };

export async function loadTryOutCollectionDeletion(id: number, signal: AbortSignal) {
  return (await apiRequest<{ data: TryOutCollectionDeletion }>(`${collectionsPath}/${id}/deletion-summary`, { signal })).data;
}

export async function deleteTryOutCollection(id: number, confirmation: TryOutCollectionDeletion) {
  try {
    return await apiRequest<TryOutCollections>(`${collectionsPath}/${id}`, { method: "DELETE", body: JSON.stringify(confirmation) });
  } catch (cause) {
    if (cause instanceof ApiError) {
      if (cause.status === 422 && cause.errors.collection?.[0]) throw new Error(cause.errors.collection[0]);
      if (cause.status === 404) throw new Error("Koleksi tidak ditemukan. Muat ulang halaman untuk memperbarui daftar.");
    }
    throw cause;
  }
}

type Assessment = { level?: string; program_name?: string; question_count?: number; published_question_count?: number; collection_id?: number | null; builder_capabilities?: { images: boolean; decimal_points: boolean }; studio_revision?: string; passages?: ({ id: number; title: string; body: string; blocks?: AssessmentPassageBlock[] | null } & AssessmentImage)[]; access_type?: "free" | "membership"; max_score: number; sort_order: number; session_passing_scores: Record<string, number> | null; id: number; program_id: number; title: string; status: string; total_passing_score: number | null; duration_minutes?: number | null; session_duration_minutes?: Partial<TryOutSessionDurations & Record<"grammar" | "reading", number>> | null; break_duration_minutes?: number | null; questions?: Question[] };
export function adminAssessmentApi(kind: "tryout" | "checkpoint" = "tryout") {
const endpoint = kind === "checkpoint" ? "/api/admin/checkpoint-packages" : "/api/admin/try-outs";
const title = kind === "checkpoint" ? "Checkpoint" : "Try Out";
function mapSettings(data: Assessment, level = data.level ?? ""): Omit<AdminAssessmentSummary, "questionCount" | "publishedQuestionCount"> {
  const durations = normalizeTryOutDurations(data.session_duration_minutes ?? undefined);
  return {
    id: String(data.id), kind, title: data.title, context: level.toUpperCase(), chapter: "", session: "", part: "",
    accessType: data.access_type ?? "membership", duration: data.duration_minutes == null ? "" : String(data.duration_minutes),
    ...(kind === "tryout" ? {
      collectionId: data.collection_id ?? null,
      sessionDurationMinutes: Object.fromEntries(tryOutTimingSessions.map(session => [session, durations[session] == null ? "" : String(durations[session])])) as AdminAssessment["sessionDurationMinutes"],
      breakDurationMinutes: data.break_duration_minutes == null ? "" : String(data.break_duration_minutes),
    } : {}),
    sessionPassingScores: data.session_passing_scores, maxScore: String(data.max_score),
    passingScore: data.total_passing_score === null ? "" : String(data.total_passing_score), order: String(data.sort_order),
    status: data.status === "published" ? "Published" : "Draft",
  };
}
function mapDetail(data: Assessment, level?: string): AdminTryOut {
  if (kind === "tryout" && (!Array.isArray(data.questions) || !Array.isArray(data.passages) || !data.studio_revision)) throw new Error("Detail paket Try Out tidak lengkap.");
  const settings = mapSettings(data, level);
  return { ...settings, builderCapabilities: kind === "tryout" ? { images: data.builder_capabilities?.images === true, decimal_points: data.builder_capabilities?.decimal_points === true } : undefined, studioRevision: data.studio_revision, passages: (data.passages ?? []).map(passage => ({ ...passage, id: String(passage.id) })), questions: (data.questions ?? []).map(question => ({ ...(kind === "tryout" ? { image: question.image, image_alt: question.image_alt, image_position: question.image_position, image_resolved_url: question.image_resolved_url } : {}), passageId: question.passage_id == null ? null : String(question.passage_id), id: String(question.id), section: assessmentSessionLabels[assessmentSessions.indexOf(question.session as typeof assessmentSessions[number])] ?? "", type: question.session === "audio" ? "Audio" : question.session === "reading" ? "Reading" : "Multiple choice", prompt: question.question, instruction: question.instruction ?? "", japanese: question.japanese ?? undefined, answers: ["A", "B", "C", "D"].map(option => question.options[option]), correctAnswer: ["A", "B", "C", "D"].indexOf(question.correct_option), explanation: question.explanation ?? "", passage: question.reading_passage ?? "", file: null, order: String(question.sort_order), status: question.status === "published" ? "Published" : "Draft", audioUrl: question.audio_url ?? "", pointValue: question.point_value })) };
}
async function loadAdminTryOuts(signal?: AbortSignal, collection?: number | null, search = ""): Promise<AdminAssessmentSummary[]> {
  const params = new URLSearchParams();
  if (collection !== undefined) params.set("collection", collection === null ? "other" : String(collection));
  if (search) params.set("search", search);
  const { data } = await apiRequest<{ data: Assessment[] }>(`${endpoint}${params.size ? `?${params}` : ""}`, { signal });
  return data.map(item => ({ ...mapSettings(item), programName: item.program_name, questionCount: item.question_count ?? 0, publishedQuestionCount: item.published_question_count ?? 0 }));
}
async function loadAdminTryOutDetail(id: string, signal?: AbortSignal) {
  const { data } = await apiRequest<{ data: Assessment }>(`${endpoint}/${id}`, { signal });
  return mapDetail(data);
}
async function loadFullAssessments(signal?: AbortSignal): Promise<AdminTryOut[]> {
  if (kind === "tryout") {
    const packages = await loadAdminTryOuts(signal);
    return Promise.all(packages.map(item => loadAdminTryOutDetail(item.id, signal)));
  }
  const [{ data }, programs] = await Promise.all([
    apiRequest<{ data: Assessment[] }>(endpoint, { signal }),
    apiRequest<{ data: { id: number; code: string }[] }>("/api/admin/programs", { signal }),
  ]);
  return Promise.all(data.map(async item => {
    const { data } = await apiRequest<{ data: Assessment }>(`${endpoint}/${item.id}`, { signal });
    return mapDetail(data, programs.data.find(program => program.id === data.program_id)?.code ?? "");
  }));
}
function imagePayload(content: AssessmentImage) {
  return { image: content.image || null, image_alt: content.image ? content.image_alt?.trim() : null, image_position: content.image_position ?? "before" };
}
function questionPayload(question: AdminAssessmentQuestion) {
  return { passage_id: question.passageId ?? null, session: assessmentSessions[assessmentSessionLabels.indexOf(question.section as typeof assessmentSessionLabels[number])], question: question.prompt, instruction: question.instruction || null, japanese: question.japanese?.text ? question.japanese : null, options: Object.fromEntries(question.answers.map((answer, index) => [["A", "B", "C", "D"][index], answer])), correct_option: ["A", "B", "C", "D"][question.correctAnswer], explanation: question.explanation || null, reading_passage: question.passageId ? null : question.passage || null, audio_url: question.audioUrl || null, point_value: question.pointValue ?? 1, sort_order: Number(question.order), status: question.status.toLowerCase() };
}
async function setAdminTryOutStatus(id: string, status: AdminAssessment["status"]) {
  await apiRequest(`${endpoint}/${id}`, { method: "PATCH", body: JSON.stringify({ status: status.toLowerCase() }) });
}
async function publishAdminTryOutQuestions(id: string) {
  return (await apiRequest<{ data: { try_out_id: number; published_count: number } }>(`${endpoint}/${id}/questions/publish`, { method: "POST" })).data;
}
function adminTryOutError(cause: unknown, item?: AdminAssessment) {
  if (!(cause instanceof ApiError)) return cause instanceof Error ? cause.message : "Permintaan belum berhasil. Silakan coba lagi.";
  if (cause.status === 401 || cause.status === 419) return "Sesi berakhir. Silakan masuk kembali.";
  if (cause.status === 403) return "Akses admin diperlukan. Anda tidak diizinkan melakukan tindakan ini.";
  if (cause.status === 422) return [cause.message, ...Object.entries(cause.errors).flatMap(([field, messages]) => {
    const questionIndex = /^questions\.(\d+)\./.exec(field);
    const passageIndex = /^passages\.(\d+)\./.exec(field);
    const question = questionIndex && item?.questions[Number(questionIndex[1])];
    const context = question ? assessmentQuestionLocation(question, item!) : passageIndex ? `Bacaan ${Number(passageIndex[1]) + 1}` : field.startsWith("settings.") ? "Pengaturan paket" : "";
    return messages.map(message => `${context ? `${context} — ` : ""}${field}: ${message}`);
  }), "Perbaiki field yang disebutkan lalu coba lagi."].join("\n");
  if (cause.status === 429) return "Terlalu banyak percobaan. Silakan coba lagi nanti.";
  if (cause.status >= 500) return `Permintaan ${title} gagal di server. Coba lagi; jika tetap gagal, hubungi pengelola server.`;
  return cause.message;
}
async function saveAdminTryOut(item: AdminTryOut, baseline?: AdminTryOut) {
  const existing = /^\d+$/.test(item.id);
  if (kind === "tryout" && existing && (!(baseline ?? item).studioRevision || !Array.isArray(item.questions) || !Array.isArray(item.passages))) {
    throw new Error("Detail paket Try Out tidak lengkap. Buka kembali paket sebelum menyimpan.");
  }
  const { data: programs } = await apiRequest<{ data: { id: number; code: string }[] }>("/api/admin/programs");
  const program = programs.find(program => program.code.toUpperCase() === item.context);
  if (!program) throw new ApiError(422);
  if (item.questions.some(question => question.file)) throw new Error("OPEN: upload audio backend belum tersedia.");
  const pointError = item.questions.map(question => assessmentPointValueError(question.pointValue, kind)).find(Boolean);
  if (pointError) throw new Error(pointError);
  if (kind !== "tryout" && item.duration !== "" && (!Number.isSafeInteger(Number(item.duration)) || Number(item.duration) < 1 || Number(item.duration) > 2147483647)) throw new ApiError(422, { duration_minutes: ["Durasi harus berupa bilangan bulat positif."] });
  if (kind === "tryout") {
    const timingError = tryOutTimingError(item);
    if (timingError) throw new Error(timingError);
    const blocksError = (item.passages ?? []).map(passage => passageBlocksError(passage.blocks)).find(Boolean);
    if (blocksError) throw new Error(blocksError);
  }
  const images = kind === "tryout" && item.builderCapabilities?.images === true;
  if (images && [...item.questions, ...item.passages ?? []].some(content => assessmentImageError(content))) throw new Error("Isi teks alternatif gambar dan pilih posisi gambar yang valid sebelum menyimpan.");
  const path = `${endpoint}${existing ? `/${item.id}` : ""}`;
  const settings = { access_type: item.accessType ?? "membership", program_id: program.id, title: item.title, max_score: Number(item.maxScore), sort_order: Number(item.order), ...(item.sessionPassingScores !== undefined ? { session_passing_scores: item.sessionPassingScores } : {}), status: item.status.toLowerCase(), ...(kind === "tryout" ? { collection_id: item.collectionId ?? null, session_duration_minutes: Object.fromEntries(tryOutTimingSessions.map(session => [session, Number(item.sessionDurationMinutes![session])])), break_duration_minutes: Number(item.breakDurationMinutes) } : { duration_minutes: item.duration === "" ? null : Number(item.duration) }), total_passing_score: item.passingScore === "" ? null : Number(item.passingScore) };
  const id = existing ? item.id : String((await apiRequest<{ data: Assessment }>(path, { method: "POST", body: JSON.stringify({ ...settings, status: "draft" }) })).data.id);
  const revision = existing ? baseline?.studioRevision ?? item.studioRevision : (await apiRequest<{ data: Assessment }>(`${endpoint}/${id}`)).data.studio_revision;
  const { data } = await apiRequest<{ data: Assessment }>(`${endpoint}/${id}/studio`, { method: "PUT", body: JSON.stringify({
    revision, settings, passages: (item.passages ?? []).map(passage => ({ id: passage.id, title: passage.title, body: kind === "tryout" && passage.blocks != null ? passageBlocksBody(passage.blocks) : passage.body, ...(images ? imagePayload(passage.blocks != null ? {} : passage) : {}), ...(kind === "tryout" && passage.blocks !== undefined ? { blocks: passage.blocks?.map(block => block.type === "text" ? { type: block.type, text: block.text } : { type: block.type, image: block.image, image_alt: block.image_alt.trim() }) ?? null } : {}) })), questions: item.questions.map(question => ({ id: question.id, content: { ...questionPayload(question), ...(images ? imagePayload(question) : {}) } })),
    deleted_question_ids: (baseline?.questions ?? []).filter(question => !item.questions.some(current => current.id === question.id)).map(question => Number(question.id)),
    deleted_passage_ids: (baseline?.passages ?? []).filter(passage => !item.passages?.some(current => current.id === passage.id)).map(passage => Number(passage.id)),
  }) });
  return kind === "tryout" ? { id, item: mapDetail(data) } : { id, rows: await loadFullAssessments() };
}
async function deleteAdminTryOut(id: string, question?: AdminAssessmentQuestion) {
  await apiRequest(`${endpoint}/${id}${question ? `/questions/${question.id}` : ""}`, { method: "DELETE" });
  return kind === "checkpoint" ? loadFullAssessments() : undefined;
}

return { loadAdminTryOuts, loadAdminTryOutDetail, loadFullAssessments, saveAdminTryOut, deleteAdminTryOut, setAdminTryOutStatus, publishAdminTryOutQuestions, adminTryOutError };
}
export const { loadAdminTryOuts, loadFullAssessments, saveAdminTryOut, deleteAdminTryOut, setAdminTryOutStatus, publishAdminTryOutQuestions, adminTryOutError } = adminAssessmentApi();
