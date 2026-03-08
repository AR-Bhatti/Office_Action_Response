import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { MessageSquarePlus, Trash2, Send, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { cn } from "@/lib/utils";

export interface InnovationCoresConversation {
  id: number;
  title: string;
  officeResponseProjectId: number;
  createdAt: string;
}

export interface InnovationCoresMessage {
  id?: number;
  role: string;
  content: string;
  createdAt?: string;
}

interface ChatInnovationCoresProps {
  projectId: number;
  /** Called when the server reports that a table update has started (show loading state). */
  onTableUpdateStart?: () => void;
  /** Called when the project has been refetched after a table update (hide loading, show success). */
  onTableUpdateComplete?: () => void;
}

export function ChatInnovationCores({ projectId, onTableUpdateStart, onTableUpdateComplete }: ChatInnovationCoresProps) {
  const { toast } = useToast();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [streamingContent, setStreamingContent] = useState("");
  const [pendingUserMessage, setPendingUserMessage] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [editingConversationId, setEditingConversationId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isStreamingRef = useRef(false);

  const base = `/api/office-response-projects/${projectId}/conversations`;

  const { data: conversations = [], isLoading: loadingList } = useQuery<InnovationCoresConversation[]>({
    queryKey: [base],
  });

  const { data: currentConversation, isLoading: loadingConv } = useQuery<InnovationCoresConversation & { messages: InnovationCoresMessage[] }>({
    queryKey: [base, selectedId],
    enabled: selectedId != null,
  });

  const createConversation = useMutation({
    mutationFn: async () => {
      const res = await fetch(base, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ title: "New Chat" }),
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: (conv: InnovationCoresConversation) => {
      queryClient.invalidateQueries({ queryKey: [base] });
      setSelectedId(conv.id);
      toast({ title: "Chat created" });
    },
    onError: () => toast({ title: "Failed to create chat", variant: "destructive" }),
  });

  const deleteConversation = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${base}/${id}`, { method: "DELETE", credentials: "include" });
      if (!res.ok) throw new Error(await res.text());
    },
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: [base] });
      if (selectedId === id) setSelectedId(conversations[0]?.id ?? null);
      setDeleteId(null);
      toast({ title: "Chat deleted" });
    },
    onError: () => toast({ title: "Failed to delete chat", variant: "destructive" }),
  });

  const updateConversationTitle = useMutation({
    mutationFn: async ({ id, title }: { id: number; title: string }) => {
      const res = await fetch(`${base}/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ title: title.trim() || "New Chat" }),
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: [base] });
      queryClient.invalidateQueries({ queryKey: [base, id] });
      setEditingConversationId(null);
      setEditingTitle("");
    },
    onError: () => toast({ title: "Failed to rename chat", variant: "destructive" }),
  });

  const scrollToBottom = () => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });

  useEffect(() => {
    scrollToBottom();
  }, [currentConversation?.messages, streamingContent, pendingUserMessage]);

  const sendMessage = async () => {
    const content = input.trim();
    if (!content || isStreamingRef.current) return;
    if (!selectedId) {
      toast({ title: "Create or select a chat first", variant: "destructive" });
      return;
    }
    setInput("");
    setPendingUserMessage(content);
    isStreamingRef.current = true;
    setStreamingContent("");
    try {
      const res = await fetch(`${base}/${selectedId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ content }),
      });
      if (!res.ok) throw new Error(await res.text());
      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      if (reader) {
        let buffer = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (line.startsWith("data: ")) {
              try {
                const data = JSON.parse(line.slice(6)) as {
                  content?: string;
                  done?: boolean;
                  error?: string;
                  table_updated?: boolean;
                  table_update_started?: boolean;
                  technical_aspects?: unknown[];
                };
                if (data.error) throw new Error(data.error);
                if (data.content) setStreamingContent((prev) => prev + data.content);
                if (data.table_update_started) onTableUpdateStart?.();
                if (data.done && data.table_updated) {
                  void queryClient
                    .refetchQueries({ queryKey: [`/api/office-response-projects/${projectId}`] })
                    .then(() => onTableUpdateComplete?.());
                }
              } catch (_) {}
            }
          }
        }
      }
      queryClient.invalidateQueries({ queryKey: [base, selectedId] });
    } catch (e) {
      toast({ title: "Failed to send message", description: e instanceof Error ? e.message : undefined, variant: "destructive" });
    } finally {
      setPendingUserMessage(null);
      setStreamingContent("");
      isStreamingRef.current = false;
    }
  };

  const messages = currentConversation?.messages ?? [];
  const isStreaming = !!streamingContent;

  return (
    <div className="flex gap-4 rounded-lg border bg-card overflow-hidden min-h-[320px] max-h-[50vh]">
      <div className="w-52 shrink-0 min-w-0 border-r bg-muted/30 flex flex-col overflow-hidden">
        <div className="p-2 border-b flex-shrink-0">
          <Button
            size="sm"
            className="w-full justify-start gap-2"
            onClick={() => createConversation.mutate()}
            disabled={createConversation.isPending}
          >
            <MessageSquarePlus className="w-4 h-4" />
            New chat
          </Button>
        </div>
        <ScrollArea className="flex-1 min-h-0 w-full min-w-0">
          <div className="p-2 space-y-1 w-full max-w-[13rem] min-w-0 overflow-hidden">
            {loadingList ? (
              <div className="flex justify-center py-4">
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
              </div>
            ) : (
              conversations.map((c) => (
                <div
                  key={c.id}
                  className={cn(
                    "group grid grid-cols-[1fr_auto] gap-1.5 items-center rounded-md px-2 py-1.5 text-sm cursor-pointer",
                    selectedId === c.id ? "bg-primary/15 text-primary font-medium" : "hover:bg-muted"
                  )}
                  onClick={() => setSelectedId(c.id)}
                >
                  {editingConversationId === c.id ? (
                    <Input
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onBlur={() => {
                        const t = editingTitle.trim();
                        if (t) updateConversationTitle.mutate({ id: c.id, title: t });
                        else setEditingConversationId(null);
                      }}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        if (e.key === "Enter") {
                          const t = editingTitle.trim();
                          if (t) updateConversationTitle.mutate({ id: c.id, title: t });
                          setEditingConversationId(null);
                        }
                        if (e.key === "Escape") setEditingConversationId(null);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="h-7 text-sm min-w-0 col-span-2"
                      autoFocus
                    />
                  ) : (
                    <>
                      <span
                        className="min-w-0 truncate"
                        title={`${c.title} — Double-click to rename`}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          setEditingConversationId(c.id);
                          setEditingTitle(c.title);
                        }}
                      >
                        {c.title}
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6 shrink-0 text-muted-foreground hover:text-destructive"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteId(c.id);
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </ScrollArea>
      </div>

      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {selectedId == null ? (
          <div className="flex-1 flex items-center justify-center text-muted-foreground p-4 text-sm">
            {conversations.length === 0 ? "Create a chat to ask questions or request table updates." : "Select a chat or create a new one."}
          </div>
        ) : (
          <>
            <ScrollArea className="flex-1 min-h-0 p-3">
              <div className="space-y-3">
                {loadingConv ? (
                  <div className="flex justify-center py-6">
                    <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                  </div>
                ) : (
                  <>
                    {messages.map((m) => (
                      <div
                        key={m.id ?? m.content.slice(0, 20)}
                        className={cn(
                          "rounded-lg px-3 py-2 max-w-[85%] w-fit text-sm",
                          m.role === "user" ? "ml-auto bg-primary text-primary-foreground" : "bg-muted"
                        )}
                      >
                        <p className="whitespace-pre-wrap">{m.content}</p>
                      </div>
                    ))}
                    {pendingUserMessage != null && (
                      <div className="rounded-lg px-3 py-2 max-w-[85%] w-fit ml-auto bg-primary text-primary-foreground text-sm">
                        <p className="whitespace-pre-wrap">{pendingUserMessage}</p>
                      </div>
                    )}
                    {isStreaming && (
                      <div className="rounded-lg px-3 py-2 max-w-[85%] w-fit bg-muted text-sm">
                        <p className="whitespace-pre-wrap">{streamingContent}</p>
                        <span className="inline-block w-2 h-4 bg-muted-foreground/60 animate-pulse ml-0.5" />
                      </div>
                    )}
                  </>
                )}
                <div ref={messagesEndRef} />
              </div>
            </ScrollArea>
            <div className="p-2 border-t flex gap-2 items-end shrink-0">
              <Textarea
                placeholder="Ask about the invention or request table changes…"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                disabled={isStreaming}
                className="flex-1 min-h-[40px] max-h-[160px] resize-y text-sm"
                rows={2}
              />
              <Button size="icon" onClick={sendMessage} disabled={!input.trim() || isStreaming} className="shrink-0 h-9 w-9">
                {isStreaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </Button>
            </div>
          </>
        )}
      </div>

      <AlertDialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this chat?</AlertDialogTitle>
            <AlertDialogDescription>
              This conversation will be permanently deleted. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteId != null && deleteConversation.mutate(deleteId)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
