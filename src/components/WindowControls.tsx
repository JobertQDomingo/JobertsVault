import { Minus, X } from "lucide-react";
import { closeWindow, minimizeWindow } from "@/api/window";
import { Button } from "./ui/button";

/** The window's own Minimize and Close, at the end of the top bar (WIN-1, DESIGN_SYSTEM §9.2). */
export function WindowControls() {
  return (
    <div className="flex gap-1">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Minimize"
        title="Minimize"
        className="text-muted-foreground"
        onClick={() => void minimizeWindow()}
      >
        <Minus aria-hidden />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Close"
        title="Close"
        className="text-muted-foreground hover:bg-danger hover:text-danger-foreground active:bg-danger active:text-danger-foreground"
        onClick={() => void closeWindow()}
      >
        <X aria-hidden />
      </Button>
    </div>
  );
}
