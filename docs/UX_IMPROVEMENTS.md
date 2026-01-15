# OpenChamber UX Improvements: Tool Execution Visibility

**Date:** 2026-01-15  
**Scope:** Tool execution feedback, stall detection, and memory leak fixes.

## Overview
Addressed the "Silent Tool Execution" issue where the UI appeared stalled during long-running or batched tool operations. The UI now provides real-time feedback on tool activity, execution time, and potential stalls.

## Changes

### 1. Visual Feedback
- **Elapsed Timer**: Added a live timer to the `WorkingPlaceholder` (e.g., "Working... (8s)").
- **Contextual Status**: Replaced generic "Working" text with tool-specific status (e.g., "Reading files", "Running command").
- **Tool Counter**: Displays the number of active tools during parallel execution (e.g., "(3 tools)").
- **Tool Queue Popover**: New component showing a detailed list of active tools and their individual execution times.

### 2. Stall Detection & Recovery
- **Stall Warning**: If a session is in the 'busy' phase but receives no events for 15 seconds, a warning "No activity for 15s" is displayed.
- **Per-Session Isolation**: Stall detection is now tracked per-session to prevent cross-talk between tabs/sessions.
- **Smart Refresh**: Added a "Refresh" button that:
  1. Re-syncs messages from the server.
  2. Checks the actual backend session status.
  3. Forces the UI to 'idle' if the backend reports it is not busy (fixing "zombie" busy states).

### 3. Architecture & Reliability
- **Memory Leak Fix**: Implemented `activeToolParts` cleanup in `useSessionStore` and `useEventStream` to remove trackers when sessions are deleted or switched.
- **Immutable State**: Refactored `activeToolParts` Map updates to use proper Zustand immutability patterns.
- **Robust Event Handling**: Improved `sessionId` extraction in `useEventStream` to handle various event shapes safely.

## Modified Files
- `packages/ui/src/components/chat/message/parts/WorkingPlaceholder.tsx`
- `packages/ui/src/components/chat/StatusRow.tsx`
- `packages/ui/src/components/chat/ToolQueuePopover.tsx` (New)
- `packages/ui/src/lib/toolDisplayNames.ts` (New)
- `packages/ui/src/hooks/useEventStream.ts`
- `packages/ui/src/stores/useSessionStore.ts`
- `packages/ui/src/stores/useUIStore.ts`
- `packages/ui/src/stores/types/sessionTypes.ts`
