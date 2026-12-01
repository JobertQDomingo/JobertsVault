import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { useMatches } from "react-router";
import { GlassPanel } from "./GlassPanel";
import { useQuickAdd } from "./QuickAddProvider";
import { Button } from "./ui/button";
import { WindowControls } from "./WindowControls";

/**
 * The page title from the route's `handle.title` (or `title`, the check-in's), then + Add and the
 * window's Minimize and Close on every screen (UI_FLOWS §1, WIN-1).
 */
export function TopBar({ title }: { title?: ReactNode }) {
  const { add } = useQuickAdd();
  const handle = useMatches()
    .map((match) => (match.handle as { title?: string } | undefined)?.title)
    .filter(Boolean)
    .pop();
  return (
    // "deep": its empty space and title move the window; its buttons don't (UI_FLOWS §1, WIN-2).
    <GlassPanel
      data-tauri-drag-region="deep"
      className="flex items-center justify-between gap-3 rounded-toolbar py-3 pr-3.5 pl-5"
    >
      <h1 className="flex items-center gap-3 text-h1">{title ?? handle}</h1>
      <div className="flex items-center gap-2">
        <Button
          variant="primary"
          aria-label="Add transaction"
          title="Add transaction (Ctrl+N)"
          aria-keyshortcuts="Control+N"
          onClick={add}
        >
          <Plus />
          Add
          <span aria-hidden className="ml-1 text-[11px] font-normal opacity-80">
            Ctrl+N
          </span>
        </Button>
        <WindowControls />
      </div>
    </GlassPanel>
  );
}
