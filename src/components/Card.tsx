import { useState } from 'react';
import { Button } from '@/components/ui/button';

export default function CardDemo() {
  const [count, setCount] = useState(0);

  return (
    <div className="w-80 rounded-lg border border-border bg-card p-6 shadow-sm">
      <h3 className="text-base font-semibold text-card-foreground">Card Demo</h3>
      <p className="mt-2 text-sm text-muted-foreground">
        Interactive card with counter to test hover and click states.
      </p>
      <div className="mt-4 flex items-center gap-3">
        <Button size="sm" onClick={() => setCount((c) => c + 1)}>
          Count: {count}
        </Button>
        <Button size="sm" variant="outline" onClick={() => setCount(0)}>
          Reset
        </Button>
      </div>
    </div>
  );
}
