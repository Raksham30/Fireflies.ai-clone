"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Loader2, Plus, Trash2, Upload, X } from "lucide-react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useCreateMeeting } from "@/hooks/use-meetings";
import { useUIModals } from "@/providers/app-providers";

const MAX_FILE_BYTES = 2 * 1024 * 1024;

const captureSchema = z.object({
  title: z.string().trim().min(1, "Meeting title is required").max(255),
  meetingDate: z.string().min(1, "Date is required"),
  meetingTime: z.string().min(1, "Time is required"),
  rawTranscript: z
    .string()
    .trim()
    .min(1, "Transcript text is required"),
});

type CaptureFormValues = z.infer<typeof captureSchema>;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function CaptureModal() {
  const { captureOpen, closeCapture, captureInitialTab } = useUIModals();
  if (!captureOpen) return null;
  return (
    <CaptureModalInner
      key={captureInitialTab}
      initialTab={captureInitialTab}
      onClose={closeCapture}
    />
  );
}

function CaptureModalInner({
  initialTab,
  onClose,
}: {
  initialTab: "upload" | "paste" | "manual";
  onClose: () => void;
}) {
  const router = useRouter();
  const createMeeting = useCreateMeeting();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<"upload" | "paste" | "manual">(
    initialTab
  );
  const [participants, setParticipants] = useState<string[]>([
    "Raksham Sharma",
  ]);
  const [participantInput, setParticipantInput] = useState("");
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    size: number;
  } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const now = new Date();
  const defaultDate = now.toISOString().slice(0, 10);
  const defaultTime = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes()
  ).padStart(2, "0")}`;

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<CaptureFormValues>({
    resolver: zodResolver(captureSchema),
    defaultValues: {
      title: "",
      meetingDate: defaultDate,
      meetingTime: defaultTime,
      rawTranscript: "",
    },
  });

  const addParticipant = () => {
    const cleaned = participantInput.trim();
    if (!cleaned) return;
    if (!participants.some((p) => p.toLowerCase() === cleaned.toLowerCase())) {
      setParticipants((prev) => [...prev, cleaned]);
    }
    setParticipantInput("");
  };

  const removeParticipant = (name: string) => {
    setParticipants((prev) => prev.filter((p) => p !== name));
  };

  const titleHasValue = () => {
    const el = document.getElementById("capture-title") as HTMLInputElement | null;
    return Boolean(el?.value.trim());
  };

  const handleFile = async (file: File) => {
    setFileError(null);
    if (!file.name.toLowerCase().endsWith(".txt")) {
      setFileError("Please select a .txt transcript file.");
      return;
    }
    if (file.size === 0) {
      setFileError("The selected file is empty.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setFileError("File size must be under 2 MB.");
      return;
    }
    const text = await file.text();
    if (!text.trim()) {
      setFileError("The selected file contains no readable text.");
      return;
    }
    setSelectedFile({ name: file.name, size: file.size });
    setValue("rawTranscript", text, { shouldValidate: true });
    if (!titleHasValue()) {
      const base = file.name.replace(/\.txt$/i, "").replace(/[-_]+/g, " ");
      setValue("title", base);
    }
  };

  const clearSelectedFile = () => {
    setSelectedFile(null);
    setFileError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const onSubmit = async (values: CaptureFormValues) => {
    if (createMeeting.isPending) return;
    const localDateTime = new Date(
      `${values.meetingDate}T${values.meetingTime}:00`
    );
    const isoDate = Number.isNaN(localDateTime.getTime())
      ? new Date().toISOString()
      : localDateTime.toISOString();

    try {
      const created = await createMeeting.mutateAsync({
        title: values.title,
        meeting_date: isoDate,
        participants,
        raw_transcript: values.rawTranscript,
        source: activeTab === "manual" ? "meet" : "upload",
      });
      reset();
      setParticipants(["Raksham Sharma"]);
      setSelectedFile(null);
      onClose();
      router.push(`/meetings/${created.id}`);
    } catch {
      // Handled via mutation onError toast + inline server error
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="capture-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#2A2A2A] bg-[#1B1B1B] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#2A2A2A] px-6 py-4">
          <div>
            <h2
              id="capture-modal-title"
              className="text-lg font-semibold text-[#F5F5F5]"
            >
              Add a meeting
            </h2>
            <p className="text-[13px] text-[#858585]">
              Upload a transcript or paste your conversation
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#858585] hover:bg-[#242424] hover:text-[#F5F5F5]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex shrink-0 gap-1 border-b border-[#2A2A2A] bg-[#161616] px-6 py-2">
          {(
            [
              ["upload", "Upload transcript"],
              ["paste", "Paste transcript"],
              ["manual", "Create manually"],
            ] as const
          ).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`rounded-lg px-3 py-1.5 text-[14px] font-medium transition ${
                activeTab === tab
                  ? "bg-[#211B3D] text-[#C4B5FD]"
                  : "text-[#A3A3A3] hover:bg-[#242424] hover:text-[#F5F5F5]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {activeTab === "upload" && (
              <div>
                {selectedFile ? (
                  <div className="flex items-center justify-between rounded-xl border border-[#2E264D] bg-[#211B3D]/40 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <FileText className="h-5 w-5 shrink-0 text-[#A78BFA]" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#F5F5F5]">
                          {selectedFile.name}
                        </p>
                        <p className="text-xs text-[#A3A3A3]">
                          {formatBytes(selectedFile.size)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={clearSelectedFile}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-300 transition hover:bg-red-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  </div>
                ) : (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      const dropped = e.dataTransfer.files?.[0];
                      if (dropped) void handleFile(dropped);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition ${
                      isDragging
                        ? "border-[#713BEB] bg-[#211B3D]/40"
                        : "border-[#333333] bg-[#161616] hover:border-[#713BEB]/60"
                    }`}
                  >
                    <Upload className="mb-2 h-6 w-6 text-[#A78BFA]" />
                    <p className="text-sm font-medium text-[#F5F5F5]">
                      Drop a .txt transcript file here or click to browse
                    </p>
                    <p className="mt-1 text-xs text-[#858585]">
                      Supports [MM:SS] Speaker: text, HH:MM:SS, or plain text (max 2 MB)
                    </p>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFile(file);
                  }}
                />
                {fileError && (
                  <p className="mt-1.5 text-xs text-red-400">{fileError}</p>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="capture-title"
                className="mb-1.5 block text-[14px] font-medium text-[#D4D4D4]"
              >
                Meeting title
              </label>
              <input
                id="capture-title"
                type="text"
                placeholder="e.g. MediLink Sprint Planning"
                {...register("title")}
                className="h-10 w-full rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 text-[15px] text-[#F5F5F5] placeholder-[#858585] focus:border-[#713BEB] focus:outline-none"
              />
              {errors.title && (
                <p className="mt-1 text-xs text-red-400">{errors.title.message}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="capture-date"
                  className="mb-1.5 block text-[14px] font-medium text-[#D4D4D4]"
                >
                  Date
                </label>
                <input
                  id="capture-date"
                  type="date"
                  {...register("meetingDate")}
                  className="h-10 w-full rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 text-[15px] text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="capture-time"
                  className="mb-1.5 block text-[14px] font-medium text-[#D4D4D4]"
                >
                  Time
                </label>
                <input
                  id="capture-time"
                  type="time"
                  {...register("meetingTime")}
                  className="h-10 w-full rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 text-[15px] text-[#F5F5F5] focus:border-[#713BEB] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[14px] font-medium text-[#D4D4D4]">
                Participants
              </label>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {participants.map((name) => (
                  <span
                    key={name}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#2A2A2A] bg-[#242424] px-3 py-1 text-[13px] text-[#F5F5F5]"
                  >
                    {name}
                    <button
                      type="button"
                      onClick={() => removeParticipant(name)}
                      className="text-[#858585] hover:text-[#F5F5F5]"
                      aria-label={`Remove ${name}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={participantInput}
                  onChange={(e) => setParticipantInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addParticipant();
                    }
                  }}
                  placeholder="Add participant name and press Enter"
                  className="h-10 flex-1 rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 text-[14px] text-[#F5F5F5] placeholder-[#858585] focus:border-[#713BEB] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addParticipant}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#2A2A2A] bg-[#242424] px-3.5 text-sm font-medium text-[#F5F5F5] hover:bg-[#2E2E2E]"
                >
                  <Plus className="h-4 w-4" />
                  Add
                </button>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="capture-transcript"
                  className="text-[14px] font-medium text-[#D4D4D4]"
                >
                  Transcript content
                </label>
                <span className="inline-flex items-center gap-1 text-xs text-[#858585]">
                  <FileText className="h-3.5 w-3.5" />
                  Example: [00:00] Raksham: Welcome everyone.
                </span>
              </div>
              <textarea
                id="capture-transcript"
                rows={5}
                placeholder={
                  "[00:00] Raksham: Welcome everyone.\n[00:15] Rahul: Deployment is pending.\n[00:32] Raksham: I will finish payments by Friday."
                }
                {...register("rawTranscript")}
                className="w-full rounded-lg border border-[#2A2A2A] bg-[#242424] p-3 text-[14px] leading-relaxed text-[#F5F5F5] placeholder-[#858585] focus:border-[#713BEB] focus:outline-none"
              />
              {errors.rawTranscript && (
                <p className="mt-1 text-xs text-red-400">
                  {errors.rawTranscript.message}
                </p>
              )}
            </div>

            {createMeeting.error && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {createMeeting.error.message}
              </div>
            )}

            <p className="text-[12px] text-[#858585]">
              Transcript text is analyzed by the configured AI service to generate summaries, chapters, and action items.
            </p>
          </div>

          {/* Sticky Footer */}
          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#2A2A2A] bg-[#161616] px-6 py-3.5">
            <button
              type="button"
              onClick={onClose}
              disabled={createMeeting.isPending}
              className="rounded-lg border border-[#2A2A2A] bg-[#242424] px-4 py-2 text-sm font-medium text-[#F5F5F5] transition hover:bg-[#2E2E2E]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMeeting.isPending}
              className="inline-flex items-center gap-2 rounded-lg bg-[#713BEB] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#814FF4] disabled:opacity-60"
            >
              {createMeeting.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {createMeeting.isPending
                ? "Processing transcript..."
                : "Create Meeting"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
