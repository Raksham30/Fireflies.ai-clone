import { apiFetch } from "./api-client";
import type {
  ChatContext,
  ChatMessage,
  ChatSession,
  ChatSessionDetail,
} from "@/types/api";

export const chatService = {
  list(): Promise<ChatSession[]> {
    return apiFetch<ChatSession[]>("/chats");
  },

  create(context: ChatContext, title?: string): Promise<ChatSession> {
    return apiFetch<ChatSession>("/chats", {
      method: "POST",
      body: JSON.stringify({ context, title }),
    });
  },

  get(chatId: number): Promise<ChatSessionDetail> {
    return apiFetch<ChatSessionDetail>(`/chats/${chatId}`);
  },

  rename(chatId: number, title: string): Promise<ChatSession> {
    return apiFetch<ChatSession>(`/chats/${chatId}`, {
      method: "PATCH",
      body: JSON.stringify({ title }),
    });
  },

  remove(chatId: number): Promise<void> {
    return apiFetch<void>(`/chats/${chatId}`, { method: "DELETE" });
  },

  sendMessage(
    chatId: number,
    message: string,
    context?: ChatContext
  ): Promise<ChatMessage> {
    return apiFetch<ChatMessage>(`/chats/${chatId}/messages`, {
      method: "POST",
      body: JSON.stringify({ message, context }),
    });
  },
};
