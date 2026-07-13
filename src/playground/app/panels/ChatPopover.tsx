import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { useState } from 'react';

interface ChatPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled?: boolean;
  onSubmit: (prompt: string) => void;
}

export default function ChatPopover({
  open,
  onOpenChange,
  disabled,
  onSubmit,
}: ChatPopoverProps) {
  const [prompt, setPrompt] = useState('');

  const handleSubmit = () => {
    const trimmed = prompt.trim();
    if (!trimmed || disabled) return;
    onSubmit(trimmed);
    setPrompt('');
    onOpenChange(false);
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor asChild>
        <div className="absolute bottom-0 left-1/2 h-0 w-0 -translate-x-1/2" />
      </PopoverAnchor>
      <PopoverContent side="bottom" align="center" className="w-96 p-3">
        <div className="flex gap-2">
          <input
            className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent"
            placeholder="Describe a change…"
            value={prompt}
            disabled={disabled}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSubmit();
              }
            }}
          />
          <Button size="sm" disabled={disabled || !prompt.trim()} onClick={handleSubmit}>
            Go
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
