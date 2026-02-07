import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { MessageSquarePlus, Trash2, Send, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { cn } from "@/lib/utils";

export interface PortfolioConversation {
  id: number;
  title: string;
  projectId: number | null;
  createdAt: string;
}

export interface PortfolioMessage {
  id?: number;
  role: string;
  content: string;
  createdAt?: string;
}

interface ChatWithPortfolioProps {
  projectId: number;
}

export function ChatWithPortfolio({ projectId }: ChatWithPortfolioProps) {
  const { toast } = useToast();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [streamingContent, setStreamingContent] = useState("");
  const [pendingUserMessage, setPendingUserMessage] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [editingConversationId, setEditingConversationId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [portfolioExpanded, setPortfolioExpanded] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isStreamingRef = useRef(false);

  const base = `/api/projects/${projectId}/portfolio/conversations`;

  const { data: conversations = [], isLoading: loadingList } = useQuery<PortfolioConversation[]>({
    queryKey: [base],
  });

  const { data: currentConversation, isLoading: loadingConv } = useQuery<PortfolioConversation & { messages: PortfolioMessage[] }>({
    queryKey: [base, selectedId],
    enabled: selectedId != null,
  });

  const createConversation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${base}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ title: "New Chat" }),
      });
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: (conv: PortfolioConversation) => {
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
                const data = JSON.parse(line.slice(6)) as { content?: string; done?: boolean; error?: string };
                if (data.error) throw new Error(data.error);
                if (data.content) setStreamingContent((prev) => prev + data.content);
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
    <div className="space-y-6">
      {/* Portfolio & context summary (collapsible) */}
      <Collapsible open={portfolioExpanded} onOpenChange={setPortfolioExpanded}>
        <Card className="border-primary/20 bg-primary/5">
          <CollapsibleTrigger asChild>
            <button type="button" className="w-full p-4 text-left flex items-center justify-between gap-2 hover:opacity-90 transition-opacity rounded-lg">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Portfolio & Invention Context</h3>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Patents, company info, product list, invention summary and independent claim
                </p>
              </div>
              {portfolioExpanded ? <ChevronUp className="w-4 h-4 shrink-0 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 shrink-0 text-muted-foreground" />}
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="px-5 pb-5 pt-0 space-y-5 border-t border-border/50 mt-0 pt-5">
              <section>
                <h3 className="text-sm font-semibold text-foreground mb-2">Patent Portfolio</h3>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li>
                    <a href="https://app.tradespace.io/disclosures/557d7ba94079c02715815928a" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium text-foreground">AR_042318: Augmented reality system for fitness</a>
                    <span className="block text-xs mt-0.5">Filing Date: 4/23/2018</span>
                  </li>
                  <li>
                    <a href="https://app.tradespace.io/disclosures/75f73347712ccb93aa3456ac2" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium text-foreground">AR_032421: Data systems for wearable augmented reality apparatus</a>
                    <span className="block text-xs mt-0.5">Filing Date: 3/24/2021</span>
                  </li>
                  <li>
                    <a href="https://app.tradespace.io/disclosures/f577c4e27b4c59aa26d78f3af" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-medium text-foreground">AR_101323: Hardware and housing setup for wearable augmented reality apparatus</a>
                    <span className="block text-xs mt-0.5">Filing Date: 10/13/2023</span>
                  </li>
                </ul>
              </section>
              <section>
                <h3 className="text-sm font-semibold text-foreground mb-2">Company Information</h3>
                <p className="text-sm text-muted-foreground mb-1">
                  <span className="font-medium text-foreground">Company Website: </span>
                  <a href="https://ghostpacer.com/" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">GhostPacer.com</a>
                </p>
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">Company Summary: </span>
                  Ghost Pacer is a Seattle-based startup building ultra-lightweight mixed reality running glasses that project a “live holographic opponent” (a virtual pacer/avatar) into a runner’s field of view to help maintain target pace, race previous runs or friends (via Strava), and follow customized workouts with heart-rate integration (e.g., with Apple Watch or Garmin).
                </p>
              </section>
              <section>
                <h3 className="text-sm font-semibold text-foreground mb-2">Product List</h3>
                <ul className="text-sm text-muted-foreground list-disc list-inside space-y-0.5">
                  <li>Ghost Pacer Augmented Reality Glasses</li>
                  <li>Ghost Pacer Companion App</li>
                </ul>
              </section>
              <section>
                <h3 className="text-sm font-semibold text-foreground mb-2">Invention Summary</h3>
                <p className="text-sm text-muted-foreground">
                  This augmented reality positioning system employs a constellation of ultra-wideband (UWB) beacons to establish the precise location and attitude of a wearable AR device. A UWB initiator, integrated directly into the headset or a connected smart device, exchanges signal pulses with the beacons to derive distance estimates based on signal time-of-flight. A processor then utilizes trilateration algorithms to convert these range measurements into a position coordinate, which is further refined by synthesizing data from inertial measurement units (IMUs), cameras, and global positioning systems (GPS) to account for orientation and movement. The system supports various geometric beacon arrangements to mitigate signal obstruction and can simultaneously track peripheral accessories, such as smartwatches or sports equipment, allowing the AR apparatus to dynamically adjust the spatial registration of virtual elements within the physical environment.
                </p>
              </section>
              <section>
                <h3 className="text-sm font-semibold text-foreground mb-2">Invention Independent Claim</h3>
                <pre className="text-sm text-muted-foreground bg-muted/50 rounded-md p-3 overflow-x-auto whitespace-pre-wrap font-sans">
                  {`An apparatus comprising:
an interface configured to communicate with a plurality of anchors;
a sensor configured to provide orientation data; and
a processor configured to:
identify an obstructed subset of the plurality of anchors based on the orientation data; and
determine a position based on ranging data associated with a non-obstructed subset of the plurality of anchors.`}
                </pre>
              </section>
            </div>
          </CollapsibleContent>
        </Card>
      </Collapsible>

      {/* Chat layout: sidebar + main */}
      <div className="flex gap-4 rounded-lg border bg-card overflow-hidden min-h-[480px] max-h-[70vh]">
        {/* Sidebar: conversation list */}
        <div className="w-56 shrink-0 min-w-0 border-r bg-muted/30 flex flex-col overflow-hidden">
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
            <div className="p-2 space-y-1 w-full max-w-[14rem] min-w-0 overflow-hidden">
              {loadingList ? (
                <div className="flex items-center justify-center py-6">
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

        {/* Main: messages + input */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {selectedId == null ? (
            <div className="flex-1 flex items-center justify-center text-muted-foreground p-6">
              {conversations.length === 0 ? "Create a chat to get started." : "Select a chat or create a new one."}
            </div>
          ) : (
            <>
              <ScrollArea className="flex-1 min-h-0 p-4">
                <div className="space-y-4">
                  {loadingConv ? (
                    <div className="flex justify-center py-8">
                      <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : (
                    <>
                      {messages.map((m) => (
                        <div
                          key={m.id ?? m.content.slice(0, 20)}
                          className={cn(
                            "rounded-lg px-3 py-2 max-w-[85%] w-fit",
                            m.role === "user" ? "ml-auto bg-primary text-primary-foreground" : "bg-muted"
                          )}
                        >
                          <p className="text-sm whitespace-pre-wrap">{m.content}</p>
                        </div>
                      ))}
                      {pendingUserMessage != null && (
                        <div className="rounded-lg px-3 py-2 max-w-[85%] w-fit ml-auto bg-primary text-primary-foreground">
                          <p className="text-sm whitespace-pre-wrap">{pendingUserMessage}</p>
                        </div>
                      )}
                      {isStreaming && (
                        <div className="rounded-lg px-3 py-2 max-w-[85%] w-fit bg-muted">
                          <p className="text-sm whitespace-pre-wrap">{streamingContent}</p>
                          <span className="inline-block w-2 h-4 bg-muted-foreground/60 animate-pulse ml-0.5" />
                        </div>
                      )}
                    </>
                  )}
                  <div ref={messagesEndRef} />
                </div>
              </ScrollArea>
              <div className="p-3 border-t flex gap-2 items-end shrink-0">
                <Textarea
                  placeholder="Message…"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  disabled={isStreaming}
                  className="flex-1 min-h-[44px] max-h-[200px] resize-y"
                  rows={2}
                />
                <Button size="icon" onClick={sendMessage} disabled={!input.trim() || isStreaming} className="shrink-0 h-10 w-10">
                  {isStreaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </Button>
              </div>
            </>
          )}
        </div>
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
