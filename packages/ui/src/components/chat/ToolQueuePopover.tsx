import React from "react";
import { RiHammerLine, RiTimeLine } from "@remixicon/react";
import { cn } from "@/lib/utils";
import { getToolDisplayName } from "@/lib/toolDisplayNames";

interface ToolProgressItem {
  tool: string;
  startedAt: number;
}

interface ToolItemRowProps {
  tool: string;
  startedAt: number;
}

const ToolItemRow: React.FC<ToolItemRowProps> = ({ tool, startedAt }) => {
  const [elapsed, setElapsed] = React.useState(0);

  React.useEffect(() => {
    const interval = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [startedAt]);

  return (
    <div className="flex items-center justify-between min-w-0 py-1 px-2 hover:bg-muted/50 rounded transition-colors">
      <div className="flex items-center gap-2 min-w-0">
        <RiHammerLine size={12} className="text-muted-foreground flex-shrink-0" />
        <span className="typography-ui-label text-foreground truncate">
          {getToolDisplayName(tool)}
        </span>
      </div>
      <div className="flex items-center gap-1 text-muted-foreground flex-shrink-0 ml-2">
        <RiTimeLine size={10} />
        <span className="typography-meta font-mono">{elapsed}s</span>
      </div>
    </div>
  );
};

interface ToolQueuePopoverProps {
  activeTools: Map<string, ToolProgressItem>;
}

export const ToolQueuePopover: React.FC<ToolQueuePopoverProps> = ({ activeTools }) => {
  const tools = [...activeTools.values()].sort((a, b) => b.startedAt - a.startedAt);

  return (
    <div className="flex flex-col min-w-[200px]">
      <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-muted/30">
        <span className="typography-ui-label font-medium text-muted-foreground">Active Tools</span>
        <span className="typography-meta bg-primary/10 text-primary px-1.5 py-0.5 rounded-full">
          {tools.length}
        </span>
      </div>
      <div className="p-1 max-h-[200px] overflow-y-auto divide-y divide-border/50">
        {tools.map((item, idx) => (
          <ToolItemRow key={idx} tool={item.tool} startedAt={item.startedAt} />
        ))}
      </div>
    </div>
  );
};
