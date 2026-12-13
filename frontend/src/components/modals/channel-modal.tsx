"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { organizationService } from "@/services/organization-service";
import { useUIModals } from "@/providers/app-providers";
import type { Channel } from "@/types/api";

const COLORS = [
  "#713BEB",
  "#3B82F6",
  "#10B981",
  "#F59E0B",
  "#EC4899",
  "#06B6D4",
];

export function ChannelModal() {
  const { channelModalOpen, editingChannel, closeChannelModal } = useUIModals();
  if (!channelModalOpen) return null;
  return (
    <ChannelModalInner
      key={editingChannel ? editingChannel.id : "new"}
      channel={editingChannel}
      onClose={closeChannelModal}
    />
  );
}

function ChannelModalInner({
  channel,
  onClose,
}: {
  channel: Channel | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(channel?.name ?? "");
  const [description, setDescription] = useState(channel?.description ?? "");
  const [color, setColor] = useState(channel?.color ?? COLORS[0]);

  const mutation = useMutation({
    mutationFn: () =>
      channel
        ? organizationService.updateChannel(channel.id, {
            name: name.trim(),
            description: description.trim(),
            color,
          })
        : organizationService.createChannel({
            name: name.trim(),
            description: description.trim(),
            color,
          }),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["channels"] });
      toast.success(
        channel ? `Updated #${saved.name}` : `Created #${saved.name}`
      );
      onClose();
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to save channel");
    },
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[#2A2A2A] bg-[#1B1B1B] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#2A2A2A] pb-3">
          <h2 className="text-base font-semibold text-[#F5F5F5]">
            {channel ? "Edit Channel" : "Create Channel"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[#858585] hover:bg-[#242424] hover:text-[#F5F5F5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || mutation.isPending) return;
            mutation.mutate();
          }}
          className="mt-4 space-y-4"
        >
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#A3A3A3]">
              Channel name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Engineering Reviews"
              className="h-10 w-full rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 text-sm text-[#F5F5F5] placeholder-[#858585] focus:border-[#713BEB] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#A3A3A3]">
              Description (optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Meetings related to..."
              className="h-10 w-full rounded-lg border border-[#2A2A2A] bg-[#242424] px-3 text-sm text-[#F5F5F5] placeholder-[#858585] focus:border-[#713BEB] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-[#A3A3A3]">
              Color
            </label>
            <div className="flex gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  style={{ backgroundColor: c }}
                  className={`h-7 w-7 rounded-full transition ${
                    color === c ? "ring-2 ring-white ring-offset-2 ring-offset-[#1B1B1B]" : ""
                  }`}
                  aria-label={`Select color ${c}`}
                />
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#2A2A2A] bg-[#242424] px-4 py-2 text-xs font-medium text-[#F5F5F5]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim() || mutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#713BEB] px-4 py-2 text-xs font-medium text-white hover:bg-[#814FF4] disabled:opacity-50"
            >
              {mutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {channel ? "Save" : "Create Channel"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
