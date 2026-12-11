import { Construction } from 'lucide-react';
import { Card } from '@/components/ui/Card';

export default function Placeholder({ title }: { title: string }) {
  return (
    <main className="page">
      <Card>
        <div className="empty">
          <Construction size={28} />
          <p>{title} view is being commissioned in the next build phase.</p>
        </div>
      </Card>
    </main>
  );
}
