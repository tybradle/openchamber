import React from "react";
import { RiArrowUpSLine, RiArrowDownSLine, RiCloseCircleLine, RiRefreshLine, RiAlertLine } from "@remixicon/react";
import { cn } from "@/lib/utils";
import { useTodoStore, type TodoItem, type TodoStatus } from "@/stores/useTodoStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { useUIStore } from "@/stores/useUIStore";
import { WorkingPlaceholder } from "./message/parts/WorkingPlaceholder";
import { isVSCodeRuntime } from "@/lib/desktop";
import { toast } from "sonner";
import { getToolDisplayName } from "@/lib/toolDisplayNames";
import { ToolQueuePopover } from "./ToolQueuePopover";
import { opencodeClient } from "@/lib/opencode/client";

const STALL_THRESHOLD_MS = 15000;

interface StallWarningProps {
  onRefresh: () => void;
  stallSeconds: number;
}

const StallWarning: React.FC<StallWarningProps> = ({ onRefresh, stallSeconds }) => {
  return (
    <div className="flex items-center gap-2 pl-[2ch] text-[var(--status-warning)] animate-in fade-in duration-300">
      <span className="flex items-center gap-1.5 typography-ui-label whitespace-nowrap">
        <RiAlertLine size={14} className="animate-pulse" />
        No activity for {stallSeconds}s
      </span>
      <button
        onClick={(e) => {
          e.stopPropagation();
          onRefresh();
        }}
        className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--status-warning)]/10 hover:bg-[var(--status-warning)]/20 transition-colors typography-ui-label text-[var(--status-warning)]"
      >
        <RiRefreshLine size={12} />
        Refresh
      </button>
    </div>
  );
};

const statusConfig: Record<TodoStatus, { textClassName: string }> = {
  in_progress: {
    textClassName: "text-foreground",
  },
  pending: {
    textClassName: "text-foreground",
  },
  completed: {
    textClassName: "text-muted-foreground line-through",
  },
  cancelled: {
    textClassName: "text-muted-foreground line-through",
  },
};

interface TodoItemRowProps {
  todo: TodoItem;
}

const TodoItemRow: React.FC<TodoItemRowProps> = ({ todo }) => {
  const config = statusConfig[todo.status] || statusConfig.pending;

  return (
    <div className="flex items-start min-w-0 py-0.5">
      <span
        className={cn(
          "flex-1 typography-ui-label",
          config.textClassName
        )}
      >
        {todo.content}
      </span>
    </div>
  );
};

const EMPTY_TODOS: TodoItem[] = [];

interface StatusRowProps {
  // Working state
  isWorking: boolean;
  statusText: string | null;
  isGenericStatus?: boolean;
  isWaitingForPermission?: boolean;
  wasAborted?: boolean;
  abortActive?: boolean;
  completionId?: string | null;
  isComplete?: boolean;
  // Abort state (for mobile/vscode)
  showAbort?: boolean;
  onAbort?: () => void;
  // Abort status display
  showAbortStatus?: boolean;
}

export const StatusRow: React.FC<StatusRowProps> = ({
  isWorking,
  statusText,
  isGenericStatus,
  isWaitingForPermission,
  wasAborted,
  abortActive,
  completionId,
  isComplete,
  showAbort,
  onAbort,
  showAbortStatus,
}) => {
  const [isExpanded, setIsExpanded] = React.useState(false);
  const [isToolsExpanded, setIsToolsExpanded] = React.useState(false);
  const currentSessionId = useSessionStore((state) => state.currentSessionId);
  const todos = useTodoStore((state) =>
    currentSessionId ? state.sessionTodos.get(currentSessionId) ?? EMPTY_TODOS : EMPTY_TODOS
  );
  const loadTodos = useTodoStore((state) => state.loadTodos);
  const { isMobile, lastEventTimestamp, sessionLastEventTimestamps } = useUIStore();
  const isCompact = isMobile || isVSCodeRuntime();

  const sessionPhase = useSessionStore((state) =>
    currentSessionId ? state.sessionActivityPhase?.get(currentSessionId) : null
  );
  const loadMessages = useSessionStore((state) => state.loadMessages);

  const activeToolParts = useSessionStore((state) =>
    currentSessionId ? state.activeToolParts.get(currentSessionId) : null
  );

  const activeToolCount = activeToolParts?.size ?? 0;
  const primaryTool = React.useMemo(() => {
    if (!activeToolParts || activeToolParts.size === 0) return null;
    return [...activeToolParts.values()].sort((a, b) => b.startedAt - a.startedAt)[0];
  }, [activeToolParts]);

  const effectiveStatusText = React.useMemo(() => {
    if (primaryTool) {
      const toolName = getToolDisplayName(primaryTool.tool);
      return activeToolCount > 1 ? `${toolName} (${activeToolCount} tools)` : toolName;
    }
    return statusText || "Working";
  }, [primaryTool, activeToolCount, statusText]);

  const [now, setNow] = React.useState(Date.now());
  React.useEffect(() => {
    if (sessionPhase !== "busy") return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [sessionPhase]);

  const sessionEventTimestamp = currentSessionId && sessionLastEventTimestamps 
    ? (sessionLastEventTimestamps.get(currentSessionId) ?? lastEventTimestamp)
    : lastEventTimestamp;

  const stallSeconds = Math.floor((now - sessionEventTimestamp) / 1000);
  const isStalled = sessionPhase === "busy" && (now - sessionEventTimestamp) > STALL_THRESHOLD_MS;

  const handleRefresh = React.useCallback(async () => {
    if (!currentSessionId) return;
    toast.info("Refreshing session...", { duration: 2000 });
    try {
      await loadMessages(currentSessionId);
      
      // Force re-check of session status after message refresh
      try {
        const status = await opencodeClient.getSessionStatus();
        let isBackendBusy = false;
        
        if (status && status[currentSessionId]) {
          const statusType = (status[currentSessionId] as any).type;
          if (statusType === 'busy' || statusType === 'retry') {
            isBackendBusy = true;
          }
        }

        // If backend is NOT busy, force UI to idle
        if (!isBackendBusy) {
           const store = useSessionStore.getState();
           if (store.sessionActivityPhase?.get(currentSessionId) === 'busy') {
             const next = new Map(store.sessionActivityPhase);
             next.set(currentSessionId, 'idle');
             useSessionStore.setState({ sessionActivityPhase: next });
           }
        }
      } catch (e) {
        console.warn("Failed to check status during refresh", e);
        // Fallback: If check fails, assume idle to unstick UI
        const store = useSessionStore.getState();
        if (store.sessionActivityPhase?.get(currentSessionId) === 'busy') {
            const next = new Map(store.sessionActivityPhase);
            next.set(currentSessionId, 'idle');
            useSessionStore.setState({ sessionActivityPhase: next });
        }
      }

      toast.success("Session refreshed");
    } catch {
      toast.error("Failed to refresh session");
    }
  }, [currentSessionId, loadMessages]);

  // Load todos when session changes
  React.useEffect(() => {
    if (currentSessionId) {
      void loadTodos(currentSessionId);
    }
  }, [currentSessionId, loadTodos]);

  // Filter out cancelled todos for display, sort by status priority
  const visibleTodos = React.useMemo(() => {
    const statusOrder: Record<TodoStatus, number> = {
      in_progress: 0,
      pending: 1,
      completed: 2,
      cancelled: 3,
    };

    return [...todos]
      .filter((todo) => todo.status !== "cancelled")
      .sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);
  }, [todos]);

  // Find the current active todo (first in_progress, or first pending)
  const activeTodo = React.useMemo(() => {
    return (
      visibleTodos.find((t) => t.status === "in_progress") ||
      visibleTodos.find((t) => t.status === "pending") ||
      null
    );
  }, [visibleTodos]);

  // Calculate progress
  const progress = React.useMemo(() => {
    const total = todos.filter((t) => t.status !== "cancelled").length;
    const completed = todos.filter((t) => t.status === "completed").length;
    return { completed, total };
  }, [todos]);

  const hasActiveTodos = visibleTodos.some((t) => t.status === "in_progress" || t.status === "pending");
  // Original logic from ChatInput
  const shouldRenderPlaceholder = !showAbortStatus && (wasAborted || !abortActive);
  
  // Track if placeholder is showing result (done/aborted) to keep StatusRow mounted
  const [placeholderShowingResult, setPlaceholderShowingResult] = React.useState(false);
  
  // Keep StatusRow rendered while:
  // - isWorking (active session)
  // - isComplete (showing "Done" result)
  // - wasAborted (showing "Aborted" result)
  // - placeholderShowingResult (placeholder still displaying result)
  // - hasActiveTodos or showAbortStatus
  const hasContent = isWorking || isComplete || wasAborted || placeholderShowingResult || hasActiveTodos || showAbortStatus;

  // Close popover when clicking outside
  const popoverRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!isExpanded && !isToolsExpanded) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setIsExpanded(false);
        setIsToolsExpanded(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isExpanded, isToolsExpanded]);

  // Don't render if nothing to show
  if (!hasContent) {
    return null;
  }

  const toggleExpanded = () => setIsExpanded((prev) => !prev);
  const toggleToolsExpanded = () => setIsToolsExpanded((prev) => !prev);

  // Abort button for mobile/vscode
  const abortButton = showAbort && onAbort ? (
    <button
      type="button"
      onClick={onAbort}
      className="flex items-center justify-center h-[1.2rem] w-[1.2rem] text-[var(--status-error)] transition-opacity hover:opacity-80 focus-visible:outline-none flex-shrink-0"
      aria-label="Stop generating"
    >
      <RiCloseCircleLine size={18} aria-hidden="true" />
    </button>
  ) : null;

  // Todo trigger button
  const todoTrigger = hasActiveTodos ? (
    <button
      type="button"
      onClick={toggleExpanded}
      className="flex items-center gap-1 flex-shrink-0 text-muted-foreground hover:text-foreground transition-colors"
    >
      {/* Desktop: show task text; Mobile/VSCode: just "Tasks" */}
      {!isCompact && activeTodo ? (
        <span className="typography-ui-label text-foreground truncate max-w-[200px]">
          {activeTodo.content}
        </span>
      ) : (
        <span className="typography-ui-label">Tasks</span>
      )}
      <span className="typography-meta">
        {progress.completed}/{progress.total}
      </span>
      {isExpanded ? (
        <RiArrowUpSLine className="h-3.5 w-3.5" />
      ) : (
        <RiArrowDownSLine className="h-3.5 w-3.5" />
      )}
    </button>
  ) : null;

  const toolsTrigger = activeToolCount > 0 ? (
    <button
      type="button"
      onClick={toggleToolsExpanded}
      className="flex items-center gap-1 flex-shrink-0 text-muted-foreground hover:text-foreground transition-colors"
    >
      <span className="typography-ui-label">Tools</span>
      <span className="typography-meta bg-primary/10 text-primary px-1 rounded-full">
        {activeToolCount}
      </span>
      {isToolsExpanded ? (
        <RiArrowUpSLine className="h-3.5 w-3.5" />
      ) : (
        <RiArrowDownSLine className="h-3.5 w-3.5" />
      )}
    </button>
  ) : null;

  return (
    <div className="chat-column mb-1" style={{ containerType: "inline-size" }}>
      {/* Main status row */}
      <div className="flex items-center justify-between pr-[2ch] py-0.5 gap-2 h-[1.2rem]">
        {/* Left: Abort status or Working placeholder */}
        <div className="flex-1 flex items-center overflow-hidden min-w-0">
          {showAbortStatus ? (
            <div className="flex h-full items-center text-[var(--status-error)] pl-[2ch]">
              <span className="flex items-center gap-1.5 typography-ui-label">
                <RiCloseCircleLine size={16} aria-hidden="true" />
                Aborted
              </span>
            </div>
          ) : isStalled ? (
            <StallWarning onRefresh={handleRefresh} stallSeconds={stallSeconds} />
          ) : shouldRenderPlaceholder ? (
            <WorkingPlaceholder
              key={currentSessionId ?? "no-session"}
              statusText={effectiveStatusText}
              isGenericStatus={!primaryTool && isGenericStatus}
              isWaitingForPermission={isWaitingForPermission}
              wasAborted={wasAborted}
              completionId={completionId ?? null}
              isComplete={isComplete}
              onResultVisibilityChange={setPlaceholderShowingResult}
            />
          ) : null}
        </div>

        {/* Right: Abort (mobile only) + Todo + Tools */}
        <div className="relative flex items-center gap-3 flex-shrink-0" ref={popoverRef}>
          {abortButton}
          {toolsTrigger}
          {todoTrigger}

          {/* Tools Popover */}
          {isToolsExpanded && activeToolParts && activeToolCount > 0 && (
            <div
              style={{ maxWidth: "calc(100cqw - 4ch)" }}
              className={cn(
                "absolute right-0 bottom-full mb-1 z-50",
                "w-max min-w-[220px]",
                "rounded-xl border border-border bg-background shadow-lg",
                "animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-2",
                "duration-150 overflow-hidden"
              )}
            >
              <ToolQueuePopover activeTools={activeToolParts} />
            </div>
          )}

          {/* Popover dropdown */}
          {isExpanded && hasActiveTodos && (
            <div
              style={{ maxWidth: "calc(100cqw - 4ch)" }}
              className={cn(
                "absolute right-0 bottom-full mb-1 z-50",
                "w-max min-w-[200px]",
                "rounded-xl border border-border bg-background shadow-md",
                "animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-2",
                "duration-150"
              )}
            >
              {/* Header */}
              <div className="flex items-center justify-between px-3 py-2 border-b border-border">
                <span className="typography-ui-label text-muted-foreground">Tasks</span>
                <span className="typography-meta text-muted-foreground">
                  {progress.completed}/{progress.total}
                </span>
              </div>

              {/* Todo list */}
              <div className="px-3 py-2 max-h-[200px] overflow-y-auto divide-y divide-border">
                {visibleTodos.map((todo) => (
                  <TodoItemRow key={todo.id} todo={todo} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
