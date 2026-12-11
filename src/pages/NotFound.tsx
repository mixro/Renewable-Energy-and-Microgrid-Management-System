import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/Card';

export default function NotFound() {
  return (
    <main className="page">
      <Card>
        <div className="empty">
          <h2 style={{ fontSize: 'var(--fs-2xl)', color: 'var(--text-primary)' }}>404 · Feeder not found</h2>
          <p>This route is de-energised.</p>
          <Link to="/" className="btn primary">
            Back to the control room
          </Link>
        </div>
      </Card>
    </main>
  );
}
