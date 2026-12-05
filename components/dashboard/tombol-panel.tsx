"use client";

import { PanelLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSidebar } from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Ciutkan atau buka panel samping. Pintasan Ctrl B / Cmd B datang dari SidebarProvider. */
export function TombolPanel() {
  const { open, toggleSidebar } = useSidebar();
  const label = open ? "Ciutkan panel samping" : "Buka panel samping";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          onClick={toggleSidebar}
          aria-label={label}
          aria-expanded={open}
          aria-keyshortcuts="Control+B Meta+B"
          className="-ml-2 aria-expanded:bg-transparent aria-expanded:hover:bg-muted"
        >
          <PanelLeft className="size-5" aria-hidden="true" strokeWidth={1.75} />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label} (Ctrl B)</TooltipContent>
    </Tooltip>
  );
}
