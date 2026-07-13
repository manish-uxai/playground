import { Button } from '@/components/ui/button';

export default function ButtonDemo() {
  return (
    <div className="flex flex-col gap-4 p-6">
      <h2 className="text-lg font-semibold text-foreground">Button Demo</h2>
      <p className="text-sm text-muted-foreground">
        A sample component for the design playground.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button>Default</Button>
        <Button variant="accent">Accent</Button>
        <Button variant="outline">Outline</Button>
        <Button variant="ghost">Ghost</Button>
      </div>
    </div>
  );
}
